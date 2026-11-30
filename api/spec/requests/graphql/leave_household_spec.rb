require 'rails_helper'

RSpec.describe "GraphQL leaveHousehold", type: :request do
  let(:owner) { create(:user) }
  let(:home) { create(:household, name: "Home", owner: owner) }
  let(:other) { create(:household, name: "Other") }
  let!(:member) { create(:user, household: home, households: [ home, other ]) }

  before { owner.update!(household: home, households: [ home ]) }

  def leave(id, new_owner_id: nil, as:)
    post "/graphql",
      params: {
        query: "mutation($id: ID!, $newOwnerId: ID) { leaveHousehold(id: $id, newOwnerId: $newOwnerId) }",
        variables: { id: id, newOwnerId: new_owner_id }
      },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  context "as a member who isn't the owner" do
    it "leaves, keeping the household, its owner and its items" do
      item = create(:timeline_item, user: member, household: home)

      expect(leave(home.id, as: member)).to eq({ "data" => { "leaveHousehold" => true } })
      expect(member.reload.households).to eq([ other ])
      expect(home.reload.owner).to eq(owner)
      expect(TimelineItem.exists?(item.id)).to be(true)
    end

    it "moves their current household to another of theirs" do
      leave(home.id, as: member)

      expect(member.reload.household).to eq(other)
    end

    it "ignores a new owner, since it isn't theirs to hand over" do
      leave(home.id, new_owner_id: member.id, as: member)

      expect(home.reload.owner).to eq(owner)
    end
  end

  context "as the owner, with other members" do
    it "hands ownership to the chosen member and leaves" do
      expect(leave(home.id, new_owner_id: member.id, as: owner)).to eq({ "data" => { "leaveHousehold" => true } })
      expect(home.reload.owner).to eq(member)
      expect(home.users).to eq([ member ])
      expect(owner.reload.household).to be_nil
    end

    it "refuses without a new owner" do
      body = leave(home.id, as: owner)

      expect(body.dig("errors", 0, "message")).to eq("Choose a new owner from the other members before leaving")
      expect(home.reload.users).to include(owner)
      expect(home.owner).to eq(owner)
    end

    it "refuses a new owner who isn't another member" do
      outsider = create(:user)

      [ outsider.id, owner.id ].each do |id|
        expect(leave(home.id, new_owner_id: id, as: owner).dig("errors", 0, "message"))
          .to eq("Choose a new owner from the other members before leaving")
      end
      expect(home.reload.owner).to eq(owner)
      expect(home.users).to include(owner)
    end
  end

  context "as the last member" do
    let!(:item) { create(:timeline_item, user: owner, household: home) }
    let!(:leftover) { Leftover.create!(name: "Soup", trash_by: 3.days.from_now, user: owner, household: home) }

    before { home.users.delete(member) }

    it "deletes the household with its tasks and leftovers" do
      expect(leave(home.id, as: owner)).to eq({ "data" => { "leaveHousehold" => true } })
      expect(Household.exists?(home.id)).to be(false)
      expect(TimelineItem.exists?(item.id)).to be(false)
      expect(Leftover.exists?(leftover.id)).to be(false)
      expect(owner.reload.household).to be_nil
    end
  end

  it "refuses a household the user isn't in" do
    stranger = create(:household)

    expect(leave(stranger.id, as: member).dig("errors", 0, "message")).to eq("Not found")
    expect(Household.exists?(stranger.id)).to be(true)
  end
end
