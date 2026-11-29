require 'rails_helper'

RSpec.describe "GraphQL leftovers", type: :request do
  let(:home) { create(:household) }
  let(:cabin) { create(:household) }
  let(:user) { create(:user, household: home, households: [ home, cabin ]) }
  let(:housemate) { create(:user, household: home, households: [ home ]) }

  let!(:mine) { create(:leftover, name: "Soup", user: user, household: home) }
  let!(:theirs) { create(:leftover, name: "Curry", user: housemate, household: home) }
  let!(:at_cabin) { create(:leftover, name: "Chili", user: user, household: cabin) }
  let!(:stranger) { create(:leftover, name: "Secret", household: create(:household)) }

  def names(variables = {})
    post "/graphql",
      params: { query: "query($h: ID) { leftovers(householdId: $h) { name } }", variables: variables },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(user)}" },
      as: :json
    response.parsed_body.dig("data", "leftovers").map { |l| l["name"] }
  end

  it "defaults to every member's leftovers in the current household" do
    expect(names).to contain_exactly("Soup", "Curry")
  end

  it "returns another household the user belongs to" do
    expect(names(h: cabin.id)).to eq([ "Chili" ])
  end

  it "returns nothing for a household the user isn't in" do
    expect(names(h: stranger.household_id)).to eq([])
  end

  it "follows a change of current household" do
    user.update!(household: cabin)

    expect(names).to eq([ "Chili" ])
  end
end
