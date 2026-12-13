require 'rails_helper'

RSpec.describe "GraphQL skipTimelineItem", type: :request do
  let(:household) { create(:household) }
  let(:creator) { create(:user, household: household, households: [ household ]) }
  let(:housemate) { create(:user, household: household, households: [ household ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let(:due) { Time.utc(2026, 3, 3, 12) }
  let!(:item) do
    create(:timeline_item, user: creator, household: household, assignee: creator,
      frequency_value: 1, frequency_unit: :weeks, last_completed_at: due - 1.week, next_due_at: due)
  end

  around { |example| travel_to(Time.utc(2026, 3, 2, 9)) { example.run } }

  def gql(query, as:, **variables)
    post "/graphql", params: { query:, variables: { id: item.id, **variables } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def skip(as:)
    gql("mutation($id: ID!) { skipTimelineItem(id: $id) { nextDueAt lastCompletedAt } }", as:)
  end

  def undo(as:, skipped_until:, next_due_at:)
    gql("mutation($id: ID!, $s: ISO8601DateTime!, $n: ISO8601DateTime!) { undoSkipTimelineItem(id: $id, skippedUntil: $s, nextDueAt: $n) { nextDueAt } }",
      as:, s: skipped_until.iso8601, n: next_due_at.iso8601)
  end

  it "moves it on to the following due date without marking it done" do
    body = skip(as: housemate)

    expect(body["data"]["skipTimelineItem"]).to eq("nextDueAt" => "2026-03-10T12:00:00Z", "lastCompletedAt" => "2026-02-24T12:00:00Z")
    expect(item.timeline_item_instances.sole).to have_attributes(scheduled_for: due, skipped_at: Time.current)
  end

  it "refuses a one-off" do
    item.update!(frequency_unit: :never)

    expect(skip(as: creator).dig("errors", 0, "message")).to eq("A one-off can't be skipped: it isn't due again")
    expect(item.reload.next_due_at).to eq(due)
  end

  it "refuses someone outside the household" do
    expect(skip(as: outsider).dig("errors", 0, "message")).to eq("Not found")
    expect(item.reload.next_due_at).to eq(due)
  end

  it "keeps another member's private task out of reach" do
    item.update!(private: true)

    expect(skip(as: housemate).dig("errors", 0, "message")).to eq("Not found")
  end

  it "can be undone" do
    skip(as: housemate)
    body = undo(as: housemate, skipped_until: due + 1.week, next_due_at: due)

    expect(body.dig("data", "undoSkipTimelineItem", "nextDueAt")).to eq("2026-03-03T12:00:00Z")
    expect(item.timeline_item_instances).to be_empty
  end

  it "can't be undone once the due date has changed since" do
    skip(as: housemate)
    item.reload.snooze!(to: due + 2.weeks)
    body = undo(as: housemate, skipped_until: due + 1.week, next_due_at: due)

    expect(body.dig("errors", 0, "message")).to eq("Its due date has changed since")
  end
end
