require 'rails_helper'

RSpec.describe "GraphQL recovery bin", type: :request do
  let(:home) { create(:household) }
  let(:cabin) { create(:household) }
  let(:user) { create(:user, household: home, households: [ home, cabin ]) }
  let(:housemate) { create(:user, household: home, households: [ home ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }

  def gql(query, as: user, **variables)
    post "/graphql", params: { query: query, variables: variables },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def bin(as: user, **variables)
    gql("query($h: ID) { deletedTimelineItems(householdId: $h) { title deletedAt } deletedLeftovers(householdId: $h) { name deletedAt } }",
      as:, **variables)["data"]
  end

  describe "deleting" do
    let!(:item) { create(:timeline_item, title: "Mop", household: home, user: housemate) }
    let!(:leftover) { create(:leftover, name: "Soup", household: home, user: housemate) }

    it "moves tasks and leftovers to the bin instead of erasing them" do
      gql("mutation($id: ID!) { deleteTimelineItem(id: $id) }", id: item.id)
      gql("mutation($id: ID!) { deleteLeftover(id: $id) }", id: leftover.id)

      expect(TimelineItem.exists?(item.id)).to be(false)
      expect(Leftover.exists?(leftover.id)).to be(false)
      expect(TimelineItem.with_deleted.find(item.id).deleted_at).to be_present
      expect(Leftover.with_deleted.find(leftover.id).deleted_at).to be_present
    end

    it "keeps a deleted task's history for when it's restored" do
      item.timeline_item_instances.create!(completed_at: 1.day.ago)
      gql("mutation($id: ID!) { deleteTimelineItem(id: $id) }", id: item.id)

      expect(TimelineItemInstance.where(timeline_item_id: item.id).count).to eq(1)
    end

    it "leaves them out of the usual lists" do
      item.destroy!
      leftover.destroy!

      data = gql("{ timelineItems { title } leftovers { name } }")["data"]
      expect(data).to eq("timelineItems" => [], "leftovers" => [])
    end

    it "tells the household, so the bin updates live" do
      expect { item.destroy! }.to have_broadcasted_to("household:#{home.id}").with(changed: "timelineItems")
    end
  end

  describe "listing" do
    before do
      travel_to(2.days.ago) { create(:timeline_item, title: "Older", household: home).destroy! }
      create(:timeline_item, title: "Newer", household: home).destroy!
      create(:timeline_item, title: "Still here", household: home)
      create(:leftover, name: "Soup", household: home).destroy!
      create(:leftover, name: "Chili", household: cabin).destroy!
      create(:leftover, name: "Secret", household: outsider.households.first).destroy!
    end

    it "shows the current household's deleted items, newest first, to any member" do
      expect(bin(as: housemate)).to match(
        "deletedTimelineItems" => [ hash_including("title" => "Newer"), hash_including("title" => "Older") ],
        "deletedLeftovers" => [ hash_including("name" => "Soup", "deletedAt" => be_present) ]
      )
    end

    it "shows another household the user belongs to" do
      expect(bin(h: cabin.id)["deletedLeftovers"].map { |l| l["name"] }).to eq([ "Chili" ])
    end

    it "shows nothing for a household the user isn't in" do
      expect(bin(h: outsider.households.first.id)).to eq("deletedTimelineItems" => [], "deletedLeftovers" => [])
    end
  end

  describe "restoring" do
    let!(:item) { create(:timeline_item, title: "Mop", household: home, assignee: housemate).tap(&:destroy!) }
    let!(:leftover) { create(:leftover, name: "Soup", household: home).tap(&:destroy!) }

    def restore_item(as: user) = gql("mutation($id: ID!) { restoreTimelineItem(id: $id) { title deletedAt assignee { id } } }", as:, id: item.id)
    def restore_leftover(as: user) = gql("mutation($id: ID!) { restoreLeftover(id: $id) { name deletedAt } }", as:, id: leftover.id)

    it "puts a task back on the timeline" do
      expect(restore_item(as: housemate).dig("data", "restoreTimelineItem"))
        .to eq("title" => "Mop", "deletedAt" => nil, "assignee" => { "id" => housemate.id.to_s })
      expect(gql("{ timelineItems { title } }").dig("data", "timelineItems")).to eq([ { "title" => "Mop" } ])
    end

    it "puts a leftover back in the list" do
      expect(restore_leftover.dig("data", "restoreLeftover")).to eq("name" => "Soup", "deletedAt" => nil)
      expect(gql("{ leftovers { name } }").dig("data", "leftovers")).to eq([ { "name" => "Soup" } ])
    end

    it "unassigns a task whose assignee left the household while it was in the bin" do
      home.users.delete(housemate)

      expect(restore_item.dig("data", "restoreTimelineItem", "assignee")).to be_nil
      expect(TimelineItem.find(item.id).assignee).to be_nil
    end

    it "tells the household" do
      expect { restore_leftover }.to have_broadcasted_to("household:#{home.id}").with(changed: "leftovers")
    end

    it "refuses someone outside the household" do
      expect(restore_item(as: outsider).dig("errors", 0, "message")).to eq("Not found")
      expect(restore_leftover(as: outsider).dig("errors", 0, "message")).to eq("Not found")
      expect(TimelineItem.with_deleted.find(item.id)).to be_deleted
    end

    it "only restores items that are in the bin" do
      live = create(:leftover, household: home)

      expect(gql("mutation($id: ID!) { restoreLeftover(id: $id) { name } }", id: live.id).dig("errors", 0, "message")).to eq("Not found")
    end
  end

  describe "deleting for good" do
    let!(:item) { create(:timeline_item, household: home).tap(&:destroy!) }
    let!(:leftover) { create(:leftover, household: home).tap(&:destroy!) }

    def purge_item(as: user) = gql("mutation($id: ID!) { purgeTimelineItem(id: $id) }", as:, id: item.id)
    def purge_leftover(as: user) = gql("mutation($id: ID!) { purgeLeftover(id: $id) }", as:, id: leftover.id)

    it "erases them, a task's history included" do
      item.timeline_item_instances.create!(completed_at: 1.day.ago)

      expect(purge_item(as: housemate).dig("data", "purgeTimelineItem")).to be(true)
      expect(purge_leftover(as: housemate).dig("data", "purgeLeftover")).to be(true)
      expect(TimelineItem.with_deleted.exists?(item.id)).to be(false)
      expect(Leftover.with_deleted.exists?(leftover.id)).to be(false)
      expect(TimelineItemInstance.where(timeline_item_id: item.id)).to be_empty
    end

    it "refuses someone outside the household" do
      expect(purge_item(as: outsider).dig("errors", 0, "message")).to eq("Not found")
      expect(purge_leftover(as: outsider).dig("errors", 0, "message")).to eq("Not found")
      expect(TimelineItem.with_deleted.exists?(item.id)).to be(true)
    end

    it "won't erase an item that isn't in the bin" do
      live = create(:timeline_item, household: home)

      expect(gql("mutation($id: ID!) { purgeTimelineItem(id: $id) }", id: live.id).dig("errors", 0, "message")).to eq("Not found")
      expect(TimelineItem.exists?(live.id)).to be(true)
    end
  end

  describe "with items in the bin" do
    it "still deletes their household, bin and all" do
      item = create(:timeline_item, household: home).tap(&:destroy!)
      leftover = create(:leftover, household: home).tap(&:destroy!)
      item.timeline_item_instances.create!

      home.destroy!

      expect(TimelineItem.with_deleted.exists?(item.id)).to be(false)
      expect(Leftover.with_deleted.exists?(leftover.id)).to be(false)
    end

    it "still deletes the account of someone who added or was assigned them" do
      user # stays in the household, so it (and its bin) outlives the account
      item = create(:timeline_item, household: home, user: housemate, assignee: housemate).tap(&:destroy!)
      leftover = create(:leftover, household: home, user: housemate).tap(&:destroy!)

      housemate.destroy_account!

      expect(TimelineItem.with_deleted.find(item.id)).to have_attributes(user_id: nil, assignee_id: nil)
      expect(Leftover.with_deleted.find(leftover.id).user_id).to be_nil
    end
  end
end
