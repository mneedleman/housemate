require 'rails_helper'

RSpec.describe "GraphQL notifications", type: :request do
  let(:aaron) { create(:user, name: "Aaron Smith") }
  let(:home) { create(:household, name: "Home", owner: aaron) }
  let!(:bert) { create(:user, name: "Bert Jones", household: home, households: [ home ]) }

  before { aaron.update!(household: home, households: [ home ]) }

  def gql(query, variables = {}, as: aaron)
    post "/graphql",
      params: { query: query, variables: variables },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  def leave(as:, new_owner_id: nil)
    gql("mutation($id: ID!, $o: ID) { leaveHousehold(id: $id, newOwnerId: $o) }", { id: home.id, o: new_owner_id }, as: as)
  end

  def notifications(as: aaron)
    gql("{ notifications { id message read householdId } unreadNotificationCount }", as: as)["data"]
  end

  describe "when a member leaves" do
    it "tells the owner" do
      leave(as: bert)

      data = notifications
      expect(data["notifications"]).to match([
        a_hash_including("message" => "Bert Jones left Home.", "read" => false, "householdId" => home.id.to_s)
      ])
      expect(data["unreadNotificationCount"]).to eq(1)
    end

    it "says how many of their tasks were unassigned" do
      create_list(:timeline_item, 2, user: aaron, household: home, assignee: bert)

      leave(as: bert)

      expect(notifications["notifications"].first["message"]).to eq("Bert Jones left Home. Their 2 tasks there were unassigned.")
    end

    it "tells the new owner, when the owner leaves and hands it over" do
      leave(as: aaron, new_owner_id: bert.id)

      expect(notifications(as: bert)["notifications"].first["message"]).to eq("Aaron Smith left Home. You're now its owner.")
      expect(notifications(as: aaron)["notifications"]).to be_empty
    end

    it "updates the owner's bell live" do
      expect { leave(as: bert) }
        .to have_broadcasted_to(aaron).from_channel(UserChannel).with(changed: "notifications")
    end

    it "tells nobody when the last member leaves and the household goes" do
      home.users.delete(bert)

      expect { leave(as: aaron) }.not_to change(Notification, :count)
    end

    it "tells nobody when the owner removes them instead" do
      gql("mutation($id: ID!, $u: ID!) { removeUserFromHousehold(id: $id, userId: $u) }", { id: home.id, u: bert.id })

      expect(Notification.count).to eq(0)
    end

    it "still reads right after the member deletes their account and the household is renamed" do
      leave(as: bert)
      bert.reload.destroy_account!
      home.update!(name: "Renamed")

      expect(notifications["notifications"].first["message"]).to eq("Bert Jones left Home.")
      expect(Notification.sole.actor).to be_nil
    end

    it "is kept, without its household, when the household is deleted" do
      leave(as: bert)
      gql("mutation($id: ID!) { deleteHousehold(id: $id) }", { id: home.id })

      expect(notifications["notifications"]).to match([
        a_hash_including("message" => "Bert Jones left Home.", "householdId" => nil)
      ])
    end
  end

  describe "managing them" do
    before { leave(as: bert) }

    let(:id) { Notification.sole.id }

    def mark(read)
      gql("mutation($id: ID!, $r: Boolean) { markNotificationRead(id: $id, read: $r) { read } }", { id: id, r: read })
    end

    it "marks one read, then unread again" do
      expect(mark(true).dig("data", "markNotificationRead", "read")).to be(true)
      expect(notifications["unreadNotificationCount"]).to eq(0)

      expect(mark(false).dig("data", "markNotificationRead", "read")).to be(false)
      expect(notifications["unreadNotificationCount"]).to eq(1)
    end

    it "marks them all read" do
      expect { gql("mutation { markAllNotificationsRead }") }
        .to have_broadcasted_to(aaron).from_channel(UserChannel).with(changed: "notifications")

      expect(notifications["unreadNotificationCount"]).to eq(0)
    end

    it "deletes one" do
      expect(gql("mutation($id: ID!) { deleteNotification(id: $id) }", { id: id }).dig("data", "deleteNotification")).to be(true)
      expect(notifications["notifications"]).to be_empty
    end

    it "won't touch someone else's" do
      body = gql("mutation($id: ID!) { deleteNotification(id: $id) }", { id: id }, as: bert)

      expect(body.dig("errors", 0, "message")).to eq("Not found")
      expect(Notification.exists?(id)).to be(true)
    end
  end
end
