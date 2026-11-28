require 'rails_helper'

RSpec.describe "GraphQL updateSettings", type: :request do
  let!(:user) { create(:user) }

  def gql(query, variables = {}, token: AuthToken.encode(user))
    headers = token ? { "Authorization" => "Bearer #{token}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  let(:mutation) { "mutation($d: Boolean) { updateSettings(dynamicItemColors: $d) { dynamicItemColors } }" }

  it "is off by default and shows on currentUser" do
    expect(gql("{ currentUser { dynamicItemColors } }").dig("data", "currentUser", "dynamicItemColors")).to be(false)
  end

  it "turns dynamic item colors on and off" do
    expect(gql(mutation, { d: true }).dig("data", "updateSettings", "dynamicItemColors")).to be(true)
    expect(user.reload.dynamic_item_colors).to be(true)

    expect(gql(mutation, { d: false }).dig("data", "updateSettings", "dynamicItemColors")).to be(false)
    expect(user.reload.dynamic_item_colors).to be(false)
  end

  it "leaves settings alone when an argument is null or omitted" do
    user.update!(dynamic_item_colors: true)

    gql(mutation, { d: nil })
    gql("mutation { updateSettings { dynamicItemColors } }")

    expect(user.reload.dynamic_item_colors).to be(true)
  end

  it "does nothing when signed out" do
    expect(gql(mutation, { d: true }, token: nil).dig("data", "updateSettings")).to be_nil
    expect(user.reload.dynamic_item_colors).to be(false)
  end
end
