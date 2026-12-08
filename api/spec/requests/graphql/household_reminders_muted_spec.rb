require 'rails_helper'

RSpec.describe "GraphQL setHouseholdRemindersMuted", type: :request do
  let!(:user) { create(:user) }
  let!(:home) { create(:household, owner: user).tap { |h| h.users << user } }
  let!(:cabin) { create(:household, owner: user).tap { |h| h.users << user } }

  def gql(query, variables = {}, token: AuthToken.encode(user))
    headers = token ? { "Authorization" => "Bearer #{token}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  let(:mutation) do
    "mutation($id: ID!, $muted: Boolean!) { setHouseholdRemindersMuted(id: $id, muted: $muted) { id remindersMuted } }"
  end

  def muted(user, household) = HouseholdMembership.find_by(user:, household:).reminders_muted

  it "is off by default and shows on households" do
    households = gql("{ households { remindersMuted } }").dig("data", "households")
    expect(households.pluck("remindersMuted")).to eq([ false, false ])
  end

  it "mutes and unmutes one household for the current user only" do
    housemate = create(:user).tap { |u| home.users << u }

    result = gql(mutation, { id: home.id, muted: true }).dig("data", "setHouseholdRemindersMuted")
    expect(result).to eq("id" => home.id.to_s, "remindersMuted" => true)
    expect(muted(user, home)).to be(true)
    expect(muted(user, cabin)).to be(false)
    expect(muted(housemate, home)).to be(false)

    gql(mutation, { id: home.id, muted: false })
    expect(muted(user, home)).to be(false)
  end

  it "doesn't touch households they're not in" do
    other = create(:household).tap { |h| h.users << create(:user) }

    expect(gql(mutation, { id: other.id, muted: true })["errors"]).to be_present
    expect(HouseholdMembership.where(household: other).pluck(:reminders_muted)).to eq([ false ])
  end

  it "starts unmuted again after leaving and rejoining" do
    gql(mutation, { id: home.id, muted: true })
    home.users.delete(user)
    home.users << user

    expect(muted(user, home)).to be(false)
  end

  it "does nothing when signed out" do
    expect(gql(mutation, { id: home.id, muted: true }, token: nil).dig("data", "setHouseholdRemindersMuted")).to be_nil
    expect(muted(user, home)).to be(false)
  end
end
