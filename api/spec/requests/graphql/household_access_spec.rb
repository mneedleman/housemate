require 'rails_helper'

RSpec.describe "Household access", type: :request do
  let(:owner) { create(:user) }
  let(:household) { create(:household, name: "Beach House", owner: owner) }
  let!(:member) { create(:user, household: household, households: [ household ]) }

  before { household.users << owner }

  def gql(query, variables = {}, as:)
    post "/graphql", params: { query: query, variables: variables },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  describe "after a member is removed" do
    let!(:item) { create(:timeline_item, user: member, household: household, title: "Water plants") }
    let!(:leftover) { Leftover.create!(user: member, household: household, name: "Soup", trash_by: 3.days.from_now) }

    before { gql("mutation($h: ID!, $u: ID!) { removeUserFromHousehold(id: $h, userId: $u) }", { h: household.id, u: member.id }, as: owner) }

    it "they can't edit or delete the tasks they created there" do
      edit = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Defaced\") { id } }", { id: item.id }, as: member)
      delete = gql("mutation($id: ID!) { deleteTimelineItem(id: $id) }", { id: item.id }, as: member)

      expect(edit.dig("errors", 0, "message")).to eq("Not found")
      expect(delete.dig("errors", 0, "message")).to eq("Not found")
      expect(item.reload.title).to eq("Water plants")
    end

    it "the members still there can edit and delete those tasks" do
      edit = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Water the plants\") { title } }", { id: item.id }, as: owner)
      delete = gql("mutation($id: ID!) { deleteTimelineItem(id: $id) }", { id: item.id }, as: owner)

      expect(edit.dig("data", "editTimelineItem", "title")).to eq("Water the plants")
      expect(delete["errors"]).to be_nil
      expect(TimelineItem.exists?(item.id)).to be(false)
    end

    it "they can't see, edit, or delete their leftovers there" do
      list = gql("{ leftovers { id } }", as: member)
      edit = gql("mutation($id: ID!) { editLeftover(id: $id, name: \"Defaced\", trashBy: \"#{1.day.from_now.iso8601}\") { id } }", { id: leftover.id }, as: member)
      delete = gql("mutation($id: ID!) { deleteLeftover(id: $id) }", { id: leftover.id }, as: member)

      expect(list.dig("data", "leftovers")).to eq([])
      expect(edit.dig("errors", 0, "message")).to eq("Not found")
      expect(delete.dig("errors", 0, "message")).to eq("Not found")
      expect(leftover.reload.name).to eq("Soup")
    end
  end

  it "a current member can still edit their own task" do
    item = create(:timeline_item, user: member, household: household)

    body = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Renamed\") { title } }", { id: item.id }, as: member)

    expect(body.dig("data", "editTimelineItem", "title")).to eq("Renamed")
  end

  describe "renaming" do
    before { owner.update!(household: household) }

    def rename(name, as:)
      gql("mutation($n: String!) { editHousehold(name: $n) { name } }", { n: name }, as: as)
    end

    it "is owner only" do
      body = rename("Mine now", as: member)

      expect(body.dig("errors", 0, "message")).to eq("Only the household's owner can rename it")
      expect(household.reload.name).to eq("Beach House")
    end

    it "works for the owner" do
      expect(rename("  Lake House ", as: owner).dig("data", "editHousehold", "name")).to eq("Lake House")
    end

    it "reports invalid names instead of pretending to succeed" do
      expect(rename("x" * 101, as: owner).dig("errors", 0, "message")).to match(/Name is too long/)
      expect(household.reload.name).to eq("Beach House")
    end
  end

  it "rejects oversized task text" do
    member.update!(household: household)

    body = gql("mutation($t: String!) { createTimelineItem(title: $t) { id } }", { t: "x" * 201 }, as: member)

    expect(body.dig("errors", 0, "message")).to match(/Title is too long/)
  end
end
