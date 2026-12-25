require 'rails_helper'

RSpec.describe "GraphQL pets", type: :request do
  let(:home) { create(:household) }
  let(:cabin) { create(:household) }
  let(:user) { create(:user, household: home, households: [ home, cabin ]) }
  let(:housemate) { create(:user, household: home, households: [ home ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }

  def gql(query, as: user, **variables)
    headers = as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {}
    post "/graphql", params: { query:, variables: }, headers:, as: :json
    response.parsed_body
  end

  describe "listing" do
    let!(:biscuit) { create(:pet, name: "Biscuit", user: housemate, household: home) }
    let!(:miso) { create(:pet, name: "Miso", species: "cat", household: home) }
    let!(:at_cabin) { create(:pet, name: "Pepper", household: cabin) }
    let!(:stranger) { create(:pet, name: "Secret", household: create(:household)) }

    def names(**variables)
      gql("query($h: ID) { pets(householdId: $h) { name } }", **variables).dig("data", "pets").map { |p| p["name"] }
    end

    it "lists the current household's pets by name" do
      expect(names).to eq([ "Biscuit", "Miso" ])
    end

    it "lists another household the user belongs to" do
      expect(names(h: cabin.id)).to eq([ "Pepper" ])
    end

    it "returns nothing for a household the user isn't in" do
      expect(names(h: stranger.household_id)).to eq([])
    end

    it "refuses a pet from another household" do
      body = gql("query($id: ID!) { pet(id: $id) { name } }", id: stranger.id)
      expect(body.dig("errors", 0, "message")).to eq("Not found")
    end

    it "needs a signed-in user" do
      expect(gql("{ pets { name } }", as: nil).dig("errors", 0, "extensions", "code")).to eq("UNAUTHENTICATED")
    end
  end

  describe "creating" do
    it "adds a pet to the current household" do
      body = gql(<<~GQL)
        mutation { createPet(name: " Biscuit ", species: dog, birthday: "2019-04-12", allergies: "") { name species birthday allergies feeding { food } } }
      GQL

      expect(body.dig("data", "createPet")).to eq(
        "name" => "Biscuit", "species" => "dog", "birthday" => "2019-04-12", "allergies" => nil, "feeding" => []
      )
      expect(Pet.last).to have_attributes(household: home, user:)
    end

    it "needs a name" do
      body = gql('mutation { createPet(name: " ", species: cat) { id } }')
      expect(body["errors"]).to be_present
      expect(Pet.count).to eq(0)
    end
  end

  describe "editing" do
    let!(:pet) { create(:pet, household: home, user: housemate, breed: "Golden Retriever", feeding: [ { food: "Kibble" } ]) }

    let(:edit) do
      <<~GQL
        mutation($id: ID!, $feeding: [FeedingEntryInput!], $notes: [String!], $breed: String) {
          editPet(id: $id, feeding: $feeding, notes: $notes, breed: $breed) {
            breed feeding { time food amount notes } notes medications { name }
          }
        }
      GQL
    end

    it "replaces the lists given, tidies them, and leaves the rest alone" do
      body = gql(edit, id: pet.id,
        feeding: [ { time: "7:00 AM", food: " Salmon kibble ", amount: "2 cups", notes: "" }, { time: "6:00 PM", food: "Salmon kibble" } ],
        notes: [ "Scared of thunder", "  " ])

      expect(body.dig("data", "editPet")).to eq(
        "breed" => "Golden Retriever",
        "feeding" => [
          { "time" => "7:00 AM", "food" => "Salmon kibble", "amount" => "2 cups", "notes" => nil },
          { "time" => "6:00 PM", "food" => "Salmon kibble", "amount" => nil, "notes" => nil }
        ],
        "notes" => [ "Scared of thunder" ],
        "medications" => [],
      )
    end

    it "saves a contact's address" do
      body = gql(<<~GQL, id: pet.id, contacts: [ { name: "Maple Street Animal Hospital", role: "Vet", address: " 412 Maple St ", phone: "" } ])
        mutation($id: ID!, $contacts: [ContactEntryInput!]) {
          editPet(id: $id, contacts: $contacts) { contacts { name role phone address notes } }
        }
      GQL

      expect(body.dig("data", "editPet", "contacts")).to eq([
        { "name" => "Maple Street Animal Hospital", "role" => "Vet", "phone" => nil, "address" => "412 Maple St", "notes" => nil }
      ])
    end

    it "clears a field passed as null" do
      expect(gql(edit, id: pet.id, breed: nil).dig("data", "editPet", "breed")).to be_nil
    end

    it "refuses an entry without its main field" do
      body = gql(edit, id: pet.id, feeding: [ { time: "7:00 AM", food: " " } ])
      expect(body.dig("errors", 0, "message")).to match(/food/)
      expect(pet.reload.feeding).to eq([ { "food" => "Kibble" } ])
    end

    it "refuses too many entries" do
      body = gql(edit, id: pet.id, notes: Array.new(Pet::MAX_ENTRIES + 1) { |i| "Note #{i}" })
      expect(body["errors"]).to be_present
    end

    it "lets a housemate edit and delete it" do
      expect(gql(edit, as: user, id: pet.id, breed: "Mutt").dig("data", "editPet", "breed")).to eq("Mutt")
      expect(gql("mutation($id: ID!) { deletePet(id: $id) }", id: pet.id).dig("data", "deletePet")).to be(true)
      expect(Pet.exists?(pet.id)).to be(false)
    end

    it "refuses someone outside the household" do
      expect(gql(edit, as: outsider, id: pet.id, breed: "Mutt").dig("errors", 0, "message")).to eq("Not found")
      expect(gql("mutation($id: ID!) { deletePet(id: $id) }", as: outsider, id: pet.id).dig("errors", 0, "message")).to eq("Not found")
      expect(pet.reload.breed).to eq("Golden Retriever")
    end
  end

  it "tells the household when a pet changes" do
    expect { create(:pet, household: home) }
      .to have_broadcasted_to(HouseholdChannel.stream_name(home.id)).with(changed: "pets")
  end
end

RSpec.describe "GraphQL care trips", type: :request do
  let(:home) { create(:household, name: "The Lake House") }
  let(:user) { create(:user, name: "Sam Rivera", household: home, households: [ home ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let!(:biscuit) { create(:pet, name: "Biscuit", household: home) }
  let!(:miso) { create(:pet, name: "Miso", species: "cat", household: home) }
  let!(:elsewhere) { create(:pet, name: "Secret", household: outsider.households.first) }
  # Care sheet links are paid for (Features::CATALOG): on Plus unless a test says otherwise
  let(:on_plus) { true }

  before { home.entitlements.create!(product: "plus") if on_plus }

  def gql(query, as: user, **variables)
    headers = as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {}
    post "/graphql", params: { query:, variables: }, headers:, as: :json
    response.parsed_body
  end

  let(:create_trip) do
    <<~GQL
      mutation($pets: [ID!]!, $start: ISO8601Date!, $end: ISO8601Date!) {
        createCareTrip(sitterName: "Jamie Chen", sitterPhone: "(555) 402-7718", startsOn: $start, endsOn: $end, petIds: $pets) {
          id sitterName pets { name } shareToken
        }
      }
    GQL
  end

  it "plans a trip with the household's pets, ignoring others" do
    body = gql(create_trip, pets: [ miso.id, biscuit.id, elsewhere.id ], start: Date.current.iso8601, end: (Date.current + 3).iso8601)
    trip = body.dig("data", "createCareTrip")

    expect(trip["pets"]).to eq([ { "name" => "Biscuit" }, { "name" => "Miso" } ])
    expect(trip["shareToken"]).to be_present
  end

  it "refuses an end before the start" do
    body = gql(create_trip, pets: [ biscuit.id ], start: (Date.current + 3).iso8601, end: Date.current.iso8601)
    expect(body.dig("errors", 0, "message")).to match(/before the start/)
  end

  describe "the household's trip" do
    let!(:past) { create(:care_trip, household: home, starts_on: Date.current - 10, ends_on: Date.current - 3) }
    let!(:later) { create(:care_trip, household: home, sitter_name: "Later", starts_on: Date.current + 20, ends_on: Date.current + 25) }
    let!(:soon) { create(:care_trip, household: home, sitter_name: "Soon", starts_on: Date.current + 2, ends_on: Date.current + 5) }

    it "is the next one that isn't over" do
      expect(gql("{ careTrip { sitterName } }").dig("data", "careTrip", "sitterName")).to eq("Soon")
    end

    it "can be edited and ended by a member, not an outsider" do
      edit = "mutation($id: ID!, $pets: [ID!]) { editCareTrip(id: $id, petIds: $pets, message: \"Thanks!\") { message pets { name } } }"
      expect(gql(edit, id: soon.id, pets: [ miso.id ]).dig("data", "editCareTrip")).to eq("message" => "Thanks!", "pets" => [ { "name" => "Miso" } ])
      expect(gql(edit, as: outsider, id: soon.id).dig("errors", 0, "message")).to eq("Not found")

      expect(gql("mutation($id: ID!) { endCareTrip(id: $id) }", as: outsider, id: soon.id)["errors"]).to be_present
      expect(gql("mutation($id: ID!) { endCareTrip(id: $id) }", id: soon.id).dig("data", "endCareTrip")).to be(true)
      expect(gql("{ careTrip { sitterName } }").dig("data", "careTrip", "sitterName")).to eq("Later")
    end
  end

  context "on the free plan" do
    let(:on_plus) { false }
    let!(:planned) { create(:care_trip, household: home, sitter_name: "Soon", starts_on: Date.current + 2, ends_on: Date.current + 5) }

    it "refuses planning or changing a trip, but one already planned can be ended, and its link still works" do
      body = gql(create_trip, pets: [ biscuit.id ], start: Date.current.iso8601, end: (Date.current + 3).iso8601)
      expect(body.dig("errors", 0)).to include("message" => "That's part of No Butler Plus.", "extensions" => { "code" => "FEATURE_UNAVAILABLE" })

      edit = gql("mutation($id: ID!) { editCareTrip(id: $id, message: \"Thanks!\") { id } }", id: planned.id)
      expect(edit.dig("errors", 0, "extensions", "code")).to eq("FEATURE_UNAVAILABLE")

      sheet = gql("query($t: String!) { careSheet(token: $t) { sitterName } }", as: nil, t: planned.share_token)
      expect(sheet.dig("data", "careSheet", "sitterName")).to eq("Soon")
      expect(gql("mutation($id: ID!) { endCareTrip(id: $id) }", id: planned.id).dig("data", "endCareTrip")).to be(true)
    end
  end

  describe "the care sheet" do
    let!(:trip) do
      create(:care_trip, household: home, user:, pets: [ biscuit ], message: "Help yourself to the fridge",
        starts_on: Date.current, ends_on: Date.current + 3)
    end
    let(:sheet) { "query($t: String!) { careSheet(token: $t) { householdName plannedBy message pets { name } } }" }

    it "opens without an account" do
      expect(gql(sheet, as: nil, t: trip.share_token).dig("data", "careSheet")).to eq(
        "householdName" => "The Lake House", "plannedBy" => "Sam", "message" => "Help yourself to the fridge",
        "pets" => [ { "name" => "Biscuit" } ]
      )
    end

    it "is null for a wrong token" do
      expect(gql(sheet, as: nil, t: "nope").dig("data", "careSheet")).to be_nil
    end

    it "stops working a day after the trip ends" do
      travel_to(Date.current + 4) { expect(gql(sheet, as: nil, t: trip.share_token).dig("data", "careSheet")).to be_present }
      travel_to(Date.current + 5) { expect(gql(sheet, as: nil, t: trip.share_token).dig("data", "careSheet")).to be_nil }
    end

    it "keeps the share token from other households" do
      body = gql("{ careTrip { shareToken } }", as: outsider)
      expect(body.dig("data", "careTrip")).to be_nil
    end
  end

  it "drops a removed pet from its trips" do
    trip = create(:care_trip, household: home, pets: [ biscuit, miso ])
    biscuit.destroy!

    expect(trip.reload.pets).to eq([ miso ])
  end
end
