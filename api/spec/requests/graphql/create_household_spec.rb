require 'rails_helper'

RSpec.describe "GraphQL createHousehold", type: :request do
  # On Plus, so it doesn't count toward the free plan's one household (see "on the free plan" below)
  let(:existing) { create(:household).tap { |household| household.entitlements.create!(product: "plus") } }
  let!(:user) { create(:user, household: existing, households: [ existing ]) }

  def create_household(variables, token: AuthToken.encode(user))
    post "/graphql",
      params: {
        query: "mutation($name: String!, $makeCurrent: Boolean) { createHousehold(name: $name, makeCurrent: $makeCurrent) { id name users { email } } }",
        variables: variables
      },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json
    response.parsed_body
  end

  it "creates the household with the user as its only member" do
    body = create_household({ name: "Beach House" })

    household = Household.find(body.dig("data", "createHousehold", "id"))
    expect(household.name).to eq("Beach House")
    expect(household.users).to eq([ user ])
    expect(household.owner).to eq(user)
    expect(body.dig("data", "createHousehold", "users")).to eq([ { "email" => user.email } ])
  end

  it "leaves the current household alone by default" do
    create_household({ name: "Beach House" })

    expect(user.reload.household).to eq(existing)
  end

  it "switches the user to it when makeCurrent is true" do
    body = create_household({ name: "Beach House", makeCurrent: true })

    expect(user.reload.household_id.to_s).to eq(body.dig("data", "createHousehold", "id"))
  end

  it "rejects a blank name without creating anything" do
    expect {
      body = create_household({ name: "   ", makeCurrent: true })
      expect(body.dig("errors", 0, "message")).to eq("Name can't be blank")
    }.not_to change(Household, :count)

    expect(user.reload.household).to eq(existing)
  end

  it "does nothing when signed out" do
    expect {
      body = create_household({ name: "Beach House" }, token: nil)
      expect(body.dig("data", "createHousehold")).to be_nil
    }.not_to change(Household, :count)
  end

  describe "on the free plan" do
    let(:existing) { create(:household, name: "Home") }

    it "refuses a second household, with code PLAN_LIMIT" do
      expect {
        body = create_household({ name: "Beach House" })
        expect(body.dig("errors", 0, "extensions", "code")).to eq("PLAN_LIMIT")
        expect(body.dig("errors", 0, "message")).to include("The free plan includes one household")
      }.not_to change(Household, :count)
    end

    it "lets someone in no household yet create one" do
      user.update!(household: nil, households: [])

      expect(create_household({ name: "Beach House" }).dig("data", "createHousehold", "name")).to eq("Beach House")
    end

    it "lets someone with Plus of their own create another" do
      user.entitlements.create!(product: "plus")

      expect(create_household({ name: "Beach House" }).dig("data", "createHousehold", "name")).to eq("Beach House")
    end

    it "counts a household whose Plus has ended" do
      existing.entitlements.create!(product: "plus", starts_at: 2.months.ago, ends_at: 1.month.ago)

      expect(create_household({ name: "Beach House" }).dig("errors", 0, "extensions", "code")).to eq("PLAN_LIMIT")
    end
  end
end
