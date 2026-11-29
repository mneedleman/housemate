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

RSpec.describe "GraphQL leftover edit and delete", type: :request do
  let(:home) { create(:household) }
  let(:creator) { create(:user, household: home, households: [ home ]) }
  let(:housemate) { create(:user, household: home, households: [ home ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let!(:leftover) { create(:leftover, name: "Soup", user: creator, household: home) }

  def gql(query, as:, **variables)
    post "/graphql", params: { query: query, variables: { id: leftover.id, **variables } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def delete_as(user) = gql("mutation($id: ID!) { deleteLeftover(id: $id) }", as: user)

  def rename_as(user)
    gql("mutation($id: ID!, $t: ISO8601DateTime!) { editLeftover(id: $id, name: \"Stew\", trashBy: $t, useBy: null) { name useBy } }",
      as: user, t: 2.days.from_now.iso8601)
  end

  it "lets a housemate delete it" do
    expect(delete_as(housemate).dig("data", "deleteLeftover")).to be(true)
    expect(Leftover.exists?(leftover.id)).to be(false)
  end

  it "refuses to delete for someone outside the household" do
    expect(delete_as(outsider).dig("errors", 0, "message")).to eq("Not found")
    expect(Leftover.exists?(leftover.id)).to be(true)
  end

  it "lets the creator edit it, including clearing a date" do
    leftover.update!(use_by: 1.day.from_now)

    expect(rename_as(creator).dig("data", "editLeftover")).to eq("name" => "Stew", "useBy" => nil)
  end

  it "lets a housemate edit it" do
    expect(rename_as(housemate).dig("data", "editLeftover", "name")).to eq("Stew")
  end

  it "refuses to edit for someone outside the household" do
    expect(rename_as(outsider).dig("errors", 0, "message")).to eq("Not found")
    expect(leftover.reload.name).to eq("Soup")
  end
end
