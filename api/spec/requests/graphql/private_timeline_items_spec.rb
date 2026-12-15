require 'rails_helper'

RSpec.describe "GraphQL private timeline items", type: :request do
  let(:owner) { create(:user, name: "Owner") }
  let(:home) { create(:household, name: "Home", owner:) }
  let(:me) { create(:user, name: "Me") }

  before do
    home.users << owner << me
    [ owner, me ].each { |user| user.update!(household: home) }
  end

  def gql(query, variables = {}, as: me)
    post "/graphql", params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def titles(as:) = gql("{ timelineItems { title } }", as:).dig("data", "timelineItems").map { |item| item["title"] }

  let!(:shared) { create(:timeline_item, household: home, user: owner, title: "Shared") }
  let!(:mine) { create(:timeline_item, household: home, user: me, title: "Mine", private: true) }

  describe "creating" do
    let(:create_mutation) do
      "mutation($p: Boolean, $a: ID) { createTimelineItem(title: \"New\", private: $p, assigneeId: $a) { private addedByMe assignee { id } } }"
    end

    it "is shared by default" do
      expect(gql(create_mutation).dig("data", "createTimelineItem")).to include("private" => false, "addedByMe" => true)
    end

    it "can be private, and then isn't assigned to anyone" do
      expect(gql(create_mutation, { p: true, a: owner.id }).dig("data", "createTimelineItem"))
        .to include("private" => true, "assignee" => nil)
    end
  end

  describe "seeing" do
    it "shows private tasks only to whoever added them, not even the owner" do
      expect(titles(as: me)).to contain_exactly("Shared", "Mine")
      expect(titles(as: owner)).to contain_exactly("Shared")
    end

    it "won't open, edit, complete or delete someone else's private task" do
      expect(gql("query($id: ID!) { timelineItem(id: $id) { title } }", { id: mine.id }, as: owner)["errors"]).to be_present
      gql("mutation($id: ID!) { completeTimelineItem(id: $id) { id } }", { id: mine.id }, as: owner)
      gql("mutation($id: ID!) { deleteTimelineItem(id: $id) }", { id: mine.id }, as: owner)
      gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Hacked\") { id } }", { id: mine.id }, as: owner)

      expect(mine.reload).to have_attributes(title: "Mine", last_completed_at: nil, deleted_at: nil)
    end

    it "keeps them out of other people's recovery bin" do
      mine.destroy
      shared.destroy

      bin = ->(as) { gql("{ deletedTimelineItems { title } }", as:).dig("data", "deletedTimelineItems").map { |i| i["title"] } }
      expect(bin.(me)).to contain_exactly("Shared", "Mine")
      expect(bin.(owner)).to contain_exactly("Shared")
    end

    it "sends reminders about them only to whoever added them" do
      mine.update!(next_due_at: 1.day.ago, schedule: { "every" => 1, "unit" => "days" })
      shared.update!(next_due_at: 10.days.from_now, schedule: { "every" => 1, "unit" => "days" })

      travel_to Time.current.change(hour: 12) do
        TaskReminder.send_due!
      end
      expect(me.notifications.count).to eq(1)
      expect(owner.notifications.count).to eq(0)
    end
  end

  describe "changing who sees it" do
    let(:edit_mutation) { "mutation($id: ID!, $p: Boolean) { editTimelineItem(id: $id, title: \"T\", private: $p) { private assignee { id } } }" }

    it "can be done by whoever added it, and unassigns it when made private" do
      own_shared = create(:timeline_item, household: home, user: me, assignee: owner)

      expect(gql(edit_mutation, { id: own_shared.id, p: true }).dig("data", "editTimelineItem"))
        .to eq("private" => true, "assignee" => nil)
      expect(gql(edit_mutation, { id: own_shared.id, p: false }).dig("data", "editTimelineItem")["private"]).to be(false)
    end

    it "can't be done by anyone else" do
      expect(gql(edit_mutation, { id: shared.id, p: true })["errors"].first["message"]).to match(/Only the person who added/)
      expect(shared.reload).not_to be_private
    end

    it "is left alone when omitted or null" do
      gql(edit_mutation, { id: mine.id, p: nil })
      gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Renamed\") { id } }", { id: mine.id })

      expect(mine.reload).to have_attributes(private: true, title: "Renamed")
    end
  end

  describe "leaving" do
    it "deletes your private tasks there for good, recovery bin included, and keeps your shared ones" do
      binned = create(:timeline_item, household: home, user: me, private: true).tap(&:destroy)
      own_shared = create(:timeline_item, household: home, user: me)

      expect(gql("{ households { myPrivateTaskCount } }").dig("data", "households", 0, "myPrivateTaskCount")).to eq(1)

      gql("mutation($id: ID!) { leaveHousehold(id: $id) }", { id: home.id })

      expect(TimelineItem.with_deleted.where(id: [ mine.id, binned.id ])).to be_empty
      expect(own_shared.reload).to be_present
      # The owner's notice doesn't mention them
      expect(owner.notifications.sole.message).to eq("Me left Home.")
    end

    it "deletes them when you're removed too" do
      gql("mutation($id: ID!, $u: ID!) { removeUserFromHousehold(id: $id, userId: $u) }", { id: home.id, u: me.id }, as: owner)

      expect(TimelineItem.with_deleted.exists?(mine.id)).to be(false)
    end

    it "deletes them with your account" do
      me.destroy_account!

      expect(TimelineItem.with_deleted.exists?(mine.id)).to be(false)
      expect(shared.reload).to be_present
    end
  end
end
