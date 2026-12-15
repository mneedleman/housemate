require 'rails_helper'

RSpec.describe "GraphQL pauses", type: :request do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:ben) { create(:user, name: "Ben") }
  let(:outsider) { create(:user) }

  before do
    household.users << ann << ben
    ann.update!(household:)
  end

  around { |example| travel_to(Time.utc(2026, 12, 14, 9)) { example.run } }

  def gql(query, variables = {}, as: ann)
    post "/graphql",
      params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  let(:create_mutation) do
    <<~GQL
      mutation($from: ISO8601Date!, $to: ISO8601Date!, $householdId: ID) {
        createPause(startsOn: $from, endsOn: $to, householdId: $householdId) { id startsOn endsOn canEdit user { id } household { id } }
      }
    GQL
  end
  let(:pauses_query) { "{ pauses { id endsOn canEdit user { id } household { id } } }" }
  let(:end_mutation) { "mutation($id: ID!, $today: ISO8601Date) { endPause(id: $id, today: $today) { id endsOn } }" }

  it "pauses you, and your housemates see it but can't change it" do
    created = gql(create_mutation, { from: "2026-12-20", to: "2026-12-28" }).dig("data", "createPause")
    expect(created).to include("user" => { "id" => ann.id.to_s }, "household" => nil, "canEdit" => true)

    seen = gql(pauses_query, {}, as: ben).dig("data", "pauses")
    expect(seen).to contain_exactly(include("id" => created["id"], "canEdit" => false))
    expect(gql(pauses_query, {}, as: outsider).dig("data", "pauses")).to be_empty
    expect(gql(end_mutation, { id: created["id"] }, as: ben)["errors"]).to be_present
  end

  it "pauses a household, which any member can end" do
    created = gql(create_mutation, { from: "2026-12-13", to: "2026-12-28", householdId: household.id }).dig("data", "createPause")
    expect(created).to include("household" => { "id" => household.id.to_s }, "user" => nil)

    ended = gql(end_mutation, { id: created["id"], today: "2026-12-14" }, as: ben).dig("data", "endPause")
    expect(ended).to include("endsOn" => "2026-12-13")
  end

  it "cancels a pause that hasn't started yet" do
    created = gql(create_mutation, { from: "2026-12-20", to: "2026-12-28" }).dig("data", "createPause")

    expect(gql(end_mutation, { id: created["id"] }).dig("data", "endPause")).to be_nil
    expect(Pause.count).to eq(0)
  end

  it "can't pause a household you're not in" do
    body = gql(create_mutation, { from: "2026-12-20", to: "2026-12-28", householdId: household.id }, as: outsider)

    expect(body["errors"]).to be_present
    expect(Pause.count).to eq(0)
  end

  it "shows when a task is paused" do
    item = create(:timeline_item, household:, user: ann, next_due_at: Time.utc(2026, 12, 13), assignee_ids: [ ann.id ])
    Pause.create!(user: ann, starts_on: Date.new(2026, 12, 14), ends_on: Date.new(2026, 12, 20))

    body = gql("{ timelineItems { id pausedUntil } }")

    expect(body.dig("data", "timelineItems")).to contain_exactly({ "id" => item.id.to_s, "pausedUntil" => "2026-12-20" })
  end
end
