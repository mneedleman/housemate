require 'rails_helper'

RSpec.describe "GraphQL shopping list", type: :request do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:ben) { create(:user, name: "Ben") }
  let(:outsider) { create(:user) }

  before do
    household.users << ann << ben
    ann.update!(household:)
    ben.update!(household:)
  end

  def gql(query, variables = {}, as: ann)
    post "/graphql",
      params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  let(:add) { "mutation($name: String!, $note: String) { addShoppingItem(name: $name, note: $note) { id name note addedBy { name } } }" }
  let(:list) { "{ shoppingList { toBuy { id name } bought { id name boughtBy { name } } usual } }" }
  let(:set_bought) { "mutation($id: ID!, $bought: Boolean!) { setShoppingItemBought(id: $id, bought: $bought) { id boughtAt boughtBy { name } } }" }

  it "adds to the household's list, without adding the same thing twice" do
    milk = gql(add, { name: "Milk", note: "2" }).dig("data", "addShoppingItem")
    expect(milk).to include("name" => "Milk", "note" => "2", "addedBy" => { "name" => "Ann" })

    again = gql(add, { name: " milk " }, as: ben).dig("data", "addShoppingItem")
    expect(again["id"]).to eq(milk["id"])

    expect(gql(list, {}, as: ben).dig("data", "shoppingList", "toBuy")).to eq([ { "id" => milk["id"], "name" => "Milk" } ])
  end

  it "ticks items off and back on, recording who bought them" do
    milk = gql(add, { name: "Milk" }).dig("data", "addShoppingItem")

    bought = gql(set_bought, { id: milk["id"], bought: true }, as: ben).dig("data", "setShoppingItemBought")
    expect(bought).to include("boughtBy" => { "name" => "Ben" })
    expect(gql(list).dig("data", "shoppingList")).to include(
      "toBuy" => [], "bought" => [ { "id" => milk["id"], "name" => "Milk", "boughtBy" => { "name" => "Ben" } } ], "usual" => [ "Milk" ]
    )

    gql(set_bought, { id: milk["id"], bought: false })
    expect(gql(list).dig("data", "shoppingList")).to include("toBuy" => [ { "id" => milk["id"], "name" => "Milk" } ], "bought" => [])
  end

  it "edits, deletes, and clears what's been bought" do
    milk = gql(add, { name: "Milk" }).dig("data", "addShoppingItem")
    eggs = gql(add, { name: "Eggs" }).dig("data", "addShoppingItem")

    gql("mutation($id: ID!) { editShoppingItem(id: $id, note: \"oat\") { id } }", { id: milk["id"] })
    expect(ShoppingItem.find(milk["id"]).note).to eq("oat")

    gql(set_bought, { id: milk["id"], bought: true })
    expect(gql("mutation { clearBoughtShoppingItems }").dig("data", "clearBoughtShoppingItems")).to eq(1)
    expect(gql(list).dig("data", "shoppingList", "bought")).to eq([])

    gql("mutation($id: ID!) { deleteShoppingItem(id: $id) }", { id: eggs["id"] })
    expect(ShoppingItem.exists?(eggs["id"])).to be(false)
  end

  it "keeps other households out" do
    milk = gql(add, { name: "Milk" }).dig("data", "addShoppingItem")

    expect(gql(set_bought, { id: milk["id"], bought: true }, as: outsider)["errors"]).to be_present
    expect(gql("query($id: ID) { shoppingList(householdId: $id) { toBuy { id } } }", { id: household.id }, as: outsider)["errors"]).to be_present
    expect(gql(list, {}, as: outsider).dig("data", "shoppingList")).to be_nil
  end
end
