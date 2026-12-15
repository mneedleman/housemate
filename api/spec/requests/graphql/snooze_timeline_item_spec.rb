require 'rails_helper'

RSpec.describe "GraphQL snoozeTimelineItem", type: :request do
  let(:household) { create(:household) }
  let(:creator) { create(:user, household: household, households: [ household ]) }
  let(:housemate) { create(:user, household: household, households: [ household ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let(:due) { Time.utc(2026, 3, 1, 12) }
  let!(:item) do
    create(:timeline_item, user: creator, household: household, assignee: creator,
      schedule: { "every" => 1, "unit" => "weeks" }, last_completed_at: due - 1.week, next_due_at: due)
  end

  around { |example| travel_to(Time.utc(2026, 3, 2, 9)) { example.run } }

  def gql(query, as:, **variables)
    post "/graphql", params: { query:, variables: { id: item.id, **variables } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def snooze(as:, to:)
    gql("mutation($id: ID!, $to: ISO8601DateTime!) { snoozeTimelineItem(id: $id, snoozedUntil: $to) { nextDueAt lastCompletedAt } }",
      as:, to: to.iso8601)
  end

  def undo(as:, snoozed_until:, next_due_at:)
    gql("mutation($id: ID!, $s: ISO8601DateTime!, $n: ISO8601DateTime!) { undoSnoozeTimelineItem(id: $id, snoozedUntil: $s, nextDueAt: $n) { nextDueAt } }",
      as:, s: snoozed_until.iso8601, n: next_due_at.iso8601)
  end

  it "puts off the due date without marking it done" do
    body = snooze(as: creator, to: Time.utc(2026, 3, 4))

    expect(body["data"]["snoozeTimelineItem"]).to eq("nextDueAt" => "2026-03-04T00:00:00Z", "lastCompletedAt" => "2026-02-22T12:00:00Z")
  end

  it "lets a housemate who isn't the assignee snooze it" do
    expect(snooze(as: housemate, to: Time.utc(2026, 3, 4))["errors"]).to be_nil
    expect(item.reload.next_due_at).to eq(Time.utc(2026, 3, 4))
  end

  it "refuses a date in the past" do
    body = snooze(as: creator, to: Time.utc(2026, 3, 2))

    expect(body.dig("errors", 0, "message")).to eq("Pick a date after it's due")
    expect(item.reload.next_due_at).to eq(due)
  end

  it "refuses someone outside the household" do
    expect(snooze(as: outsider, to: Time.utc(2026, 3, 4)).dig("errors", 0, "message")).to eq("Not found")
    expect(item.reload.next_due_at).to eq(due)
  end

  it "keeps another member's private task out of reach" do
    item.update!(private: true)

    expect(snooze(as: housemate, to: Time.utc(2026, 3, 4)).dig("errors", 0, "message")).to eq("Not found")
  end

  it "can be undone" do
    snooze(as: housemate, to: Time.utc(2026, 3, 4))
    body = undo(as: housemate, snoozed_until: Time.utc(2026, 3, 4), next_due_at: due)

    expect(body.dig("data", "undoSnoozeTimelineItem", "nextDueAt")).to eq("2026-03-01T12:00:00Z")
  end

  it "can't be undone once the due date has changed since" do
    snooze(as: housemate, to: Time.utc(2026, 3, 4))
    item.reload.complete!
    body = undo(as: housemate, snoozed_until: Time.utc(2026, 3, 4), next_due_at: due)

    expect(body.dig("errors", 0, "message")).to eq("Its due date has changed since")
    expect(item.reload.next_due_at).to eq(Time.utc(2026, 3, 9, 9))
  end
end
