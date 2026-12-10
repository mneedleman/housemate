require 'rails_helper'

RSpec.describe "GraphQL one-off timeline items", type: :request do
  let(:household) { create(:household) }
  let(:ann) { create(:user, household:, households: [ household ]) }
  let(:ben) { create(:user, household:, households: [ household ]) }

  def gql(query, variables = {}, as: ann)
    post "/graphql", params: { query:, variables: }, headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def timeline_ids = gql("{ timelineItems { id } }").dig("data", "timelineItems").map { |item| item["id"].to_i }

  let!(:item) do
    create(:timeline_item, household:, user: ann, frequency_unit: :never, next_due_at: Time.utc(2026, 1, 20))
  end

  it "creates one, ignoring any repeat number" do
    body = gql("mutation { createTimelineItem(title: \"Fix the gate\", frequencyUnit: never, frequencyValue: 2) " \
      "{ id oneOff done frequencyValue frequencyUnit } }")

    expect(body["errors"]).to be_nil
    expect(body.dig("data", "createTimelineItem"))
      .to include("oneOff" => true, "done" => false, "frequencyValue" => nil, "frequencyUnit" => "Never")
  end

  it "says repeating tasks aren't one-offs" do
    weekly = create(:timeline_item, household:, user: ann, frequency_value: 1, frequency_unit: :weeks)

    expect(gql("{ timelineItems { id oneOff done } }").dig("data", "timelineItems"))
      .to include({ "id" => weekly.id.to_s, "oneOff" => false, "done" => false })
  end

  it "leaves the timeline once it's done, and comes back when that's undone" do
    expect(timeline_ids).to include(item.id)

    completed = travel_to(Time.utc(2026, 1, 18)) do
      gql("mutation($id: ID!) { completeTimelineItem(id: $id) { done lastCompletedAt nextDueAt } }", { id: item.id }, as: ben)
    end
    expect(completed.dig("data", "completeTimelineItem")).to include("done" => true, "nextDueAt" => nil)
    expect(timeline_ids).not_to include(item.id)

    undone = gql(
      "mutation($id: ID!, $c: ISO8601DateTime!, $n: ISO8601DateTime) " \
      "{ undoCompleteTimelineItem(id: $id, completedAt: $c, lastCompletedAt: null, nextDueAt: $n) { done nextDueAt } }",
      { id: item.id, c: completed.dig("data", "completeTimelineItem", "lastCompletedAt"), n: "2026-01-20T00:00:00Z" }
    )
    expect(undone.dig("data", "undoCompleteTimelineItem")).to eq("done" => false, "nextDueAt" => "2026-01-20T00:00:00Z")
    expect(timeline_ids).to include(item.id)
  end

  it "doesn't send it to the recovery bin when it's done" do
    item.complete!

    expect(gql("{ recoveryBin { deletedTimelineItems { id } } }").dig("data", "recoveryBin", "deletedTimelineItems"))
      .to be_blank
  end

  it "stops taking turns when edited to a one-off, leaving it with whoever's turn it was" do
    rotating = create(:timeline_item, household:, user: ann, frequency_value: 1, frequency_unit: :weeks)
      .rotate_between!([ ann.id, ben.id ], start: ben.id)

    body = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Bins\", frequencyUnit: never) { oneOff rotation { id } assignees { id } } }",
      { id: rotating.id })

    expect(body["errors"]).to be_nil
    expect(body.dig("data", "editTimelineItem")).to eq("oneOff" => true, "rotation" => nil, "assignees" => [ { "id" => ben.id.to_s } ])
  end

  it "refuses to have a one-off take turns" do
    body = gql("mutation($id: ID!, $r: [ID!]) { editTimelineItem(id: $id, title: \"Bins\", rotationUserIds: $r) { id } }",
      { id: item.id, r: [ ann.id, ben.id ] })

    expect(body.dig("errors", 0, "message")).to match(/can't take turns/)
    expect(item.reload.rotation).to be_nil
  end
end
