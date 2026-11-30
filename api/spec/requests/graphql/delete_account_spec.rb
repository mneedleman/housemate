require 'rails_helper'

RSpec.describe "GraphQL deleteAccount", type: :request do
  let(:user) { create(:user, password: "correct-horse") }
  let(:housemate) { create(:user) }
  let(:owned) { create(:household, name: "Owned Flat", owner: user) }
  let(:joined) { create(:household, name: "Joined Flat", owner: housemate) }
  let(:solo) { create(:household, name: "Solo Cabin", owner: user) }

  before do
    owned.users << [ user, housemate ]
    joined.users << [ user, housemate ]
    solo.users << user
    user.update!(household: owned)
    housemate.update!(household: owned)
  end

  def delete_account(password: "correct-horse", new_owners: [], as: user)
    post "/graphql",
      params: {
        query: "mutation($p: String!, $o: [NewOwnerInput!]) { deleteAccount(password: $p, newOwners: $o) }",
        variables: { p: password, o: new_owners }
      },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  let(:hand_over) { [ { householdId: owned.id.to_s, userId: housemate.id.to_s } ] }

  it "deletes the account, handing owned households to the chosen member" do
    expect(delete_account(new_owners: hand_over)).to eq({ "data" => { "deleteAccount" => true } })

    expect(User.exists?(user.id)).to be(false)
    expect(owned.reload.owner).to eq(housemate)
    expect(owned.users).to eq([ housemate ])
    expect(joined.reload.users).to eq([ housemate ])
  end

  it "deletes households where they were the only member, with their tasks and leftovers" do
    item = create(:timeline_item, user: user, household: solo)
    leftover = create(:leftover, user: user, household: solo)

    delete_account(new_owners: hand_over)

    expect(Household.exists?(solo.id)).to be(false)
    expect(TimelineItem.exists?(item.id)).to be(false)
    expect(Leftover.exists?(leftover.id)).to be(false)
  end

  it "keeps what they added to shared households, without a creator" do
    item = create(:timeline_item, user: user, household: joined)
    leftover = create(:leftover, user: user, household: owned)

    delete_account(new_owners: hand_over)

    expect(item.reload.user).to be_nil
    expect(leftover.reload.user).to be_nil
    expect(housemate.household_timeline_items).to include(item)
  end

  it "cancels the invitations they sent" do
    invitation = Invitation.create!(household: owned, inviter: user, email: "friend@example.com")

    delete_account(new_owners: hand_over)

    expect(Invitation.exists?(invitation.id)).to be(false)
  end

  it "requires a new owner for each shared household they own, changing nothing otherwise" do
    body = delete_account

    expect(body.dig("errors", 0, "message")).to eq("Choose a new owner for Owned Flat")
    expect(User.exists?(user.id)).to be(true)
    expect(Household.exists?(solo.id)).to be(true)
  end

  it "won't hand a household to someone outside it" do
    outsider = create(:user)
    body = delete_account(new_owners: [ { householdId: owned.id.to_s, userId: outsider.id.to_s } ])

    expect(body.dig("errors", 0, "message")).to eq("Choose a new owner for Owned Flat")
    expect(User.exists?(user.id)).to be(true)
  end

  it "requires the password" do
    body = delete_account(password: "wrong", new_owners: hand_over)

    expect(body.dig("errors", 0, "message")).to eq("Your password is incorrect")
    expect(User.exists?(user.id)).to be(true)
  end

  it "stops their sign-in working" do
    token = AuthToken.encode(user)
    delete_account(new_owners: hand_over)

    post "/graphql", params: { query: "{ currentUser { id } }" }, headers: { "Authorization" => "Bearer #{token}" }, as: :json
    expect(response.parsed_body.dig("data", "currentUser")).to be_nil
  end

  it "tells the households they were in that their members changed" do
    expect { delete_account(new_owners: hand_over) }
      .to have_broadcasted_to("household:#{owned.id}").with(changed: "households")
      .and have_broadcasted_to("household:#{joined.id}").with(changed: "households")
  end
end
