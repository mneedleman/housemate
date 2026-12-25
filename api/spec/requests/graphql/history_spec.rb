require 'rails_helper'

RSpec.describe "GraphQL history and stats", type: :request do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:ben) { create(:user, name: "Ben") }

  before do
    household.users << ann << ben
    ann.update!(household:)
    ben.update!(household:)
    # Stats are paid for (Features::CATALOG); started before the time the tests travel to
    household.entitlements.create!(product: "plus", starts_at: Time.utc(2026, 1, 1))
  end

  around { |example| travel_to(Time.utc(2026, 12, 14, 12)) { example.run } }

  def gql(query, variables = {}, as: ann)
    post "/graphql",
      params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  it "lists a task's history, most recent first" do
    item = create(:timeline_item, household:, user: ann, time_zone: "UTC", next_due_at: Time.utc(2026, 12, 10))
    item.complete!(at: Time.utc(2026, 12, 11, 9), by: ben)
    item.snooze!(to: Time.utc(2026, 12, 20), now: Time.utc(2026, 12, 12), by: ann)

    body = gql("query($id: ID!) { timelineItem(id: $id) { history { kind at dueAt onTime daysLate user { name } } } }", { id: item.id })

    expect(body.dig("data", "timelineItem", "history")).to eq([
      { "kind" => "SNOOZED", "at" => "2026-12-12T00:00:00Z", "dueAt" => "2026-12-18T09:00:00Z", "onTime" => nil, "daysLate" => nil, "user" => { "name" => "Ann" } },
      { "kind" => "DONE", "at" => "2026-12-11T09:00:00Z", "dueAt" => "2026-12-10T00:00:00Z", "onTime" => false, "daysLate" => 1, "user" => { "name" => "Ben" } }
    ])
  end

  it "gives the household's stats" do
    item = create(:timeline_item, household:, user: ann, time_zone: "UTC", next_due_at: Time.utc(2026, 12, 10))
    item.complete!(at: Time.utc(2026, 12, 10, 9), by: ben)

    body = gql("{ householdStats(days: 7) { days done doneOnTime people { user { name } done share } tasks { task { id } done } } }")

    expect(body.dig("data", "householdStats")).to include(
      "days" => 7, "done" => 1, "doneOnTime" => 1,
      "people" => [ { "user" => { "name" => "Ben" }, "done" => 1, "share" => 1.0 }, { "user" => { "name" => "Ann" }, "done" => 0, "share" => 0.0 } ],
      "tasks" => [ { "task" => { "id" => item.id.to_s }, "done" => 1 } ]
    )
    expect(gql("{ householdStats(days: 12) { done } }")["errors"]).to be_present
  end

  it "doesn't show another household's stats" do
    other = create(:household)

    expect(gql("query($id: ID) { householdStats(householdId: $id) { done } }", { id: other.id })["errors"]).to be_present
  end

  it "refuses the stats in a household that isn't on Plus, but still lists done one-offs and a task's history" do
    household.entitlements.destroy_all
    item = create(:timeline_item, household:, user: ann, schedule: nil, title: "Clean gutters", time_zone: "UTC")
    item.complete!(at: Time.utc(2026, 12, 1, 9), by: ann)

    body = gql("{ householdStats { done } }")
    expect(body.dig("errors", 0)).to include("message" => "That's part of No Butler Plus.", "extensions" => { "code" => "FEATURE_UNAVAILABLE" })
    expect(gql("{ doneTasks { title } }").dig("data", "doneTasks")).to eq([ { "title" => "Clean gutters" } ])
    expect(gql("query($id: ID!) { timelineItem(id: $id) { history { kind } } }", { id: item.id }).dig("data", "timelineItem", "history"))
      .to eq([ { "kind" => "DONE" } ])
  end

  it "lists done one-offs, and giving one a schedule puts it back on the timeline from when it was done" do
    done = create(:timeline_item, household:, user: ann, schedule: nil, title: "Clean gutters", time_zone: "UTC")
    done.complete!(at: Time.utc(2026, 12, 1, 9), by: ann)
    create(:timeline_item, household:, user: ann, schedule: nil, title: "Not done yet")
    create(:timeline_item, household:, user: ben, schedule: nil, private: true).complete!(by: ben)

    body = gql("{ doneTasks { id title lastCompletedAt } }")
    expect(body.dig("data", "doneTasks")).to eq([ { "id" => done.id.to_s, "title" => "Clean gutters", "lastCompletedAt" => "2026-12-01T09:00:00Z" } ])

    gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Clean gutters\", schedule: { every: 1, unit: months }) { id } }", { id: done.id }).then { |res| expect(res["errors"]).to be_nil }

    expect(done.reload).to have_attributes(done?: false, next_due_at: Time.utc(2027, 1, 1, 9))
    expect(gql("{ doneTasks { id } }").dig("data", "doneTasks")).to be_empty
  end
end
