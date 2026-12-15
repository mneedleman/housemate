require 'rails_helper'

RSpec.describe "GraphQL completeTimelineItem", type: :request do
  let(:household) { create(:household) }
  let(:creator) { create(:user, household: household, households: [ household ]) }
  let(:housemate) { create(:user, household: household, households: [ household ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let!(:item) { create(:timeline_item, user: creator, household: household, last_completed_at: nil) }

  def complete(as:)
    post "/graphql",
      params: { query: "mutation($id: ID!) { completeTimelineItem(id: $id) { id lastCompletedAt } }", variables: { id: item.id } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  it "lets the creator mark it done" do
    freeze_time do
      body = complete(as: creator)

      expect(body["errors"]).to be_nil
      expect(item.reload.last_completed_at).to eq(Time.current)
    end
  end

  it "schedules the next due date one interval out" do
    item.update!(schedule: { "every" => 2, "unit" => "days" })

    travel_to Time.utc(2026, 3, 1, 12) do
      complete(as: housemate)
    end

    expect(item.reload.next_due_at).to eq(Time.utc(2026, 3, 3, 12))
  end

  it "lets another member of the household mark it done" do
    body = complete(as: housemate)

    expect(body["errors"]).to be_nil
    expect(item.reload.last_completed_at).to be_present
  end

  it "uses the server's clock" do
    travel_to Time.utc(2026, 3, 1, 12) do
      expect(complete(as: housemate).dig("data", "completeTimelineItem", "lastCompletedAt")).to eq("2026-03-01T12:00:00Z")
    end
  end

  it "refuses someone outside the household" do
    body = complete(as: outsider)

    expect(body.dig("errors", 0, "message")).to eq("Not found")
    expect(item.reload.last_completed_at).to be_nil
  end

  it "lets a housemate edit and delete it too" do
    gql_as = lambda do |query|
      post "/graphql", params: { query: query, variables: { id: item.id } },
        headers: { "Authorization" => "Bearer #{AuthToken.encode(housemate)}" }, as: :json
      response.parsed_body
    end

    expect(gql_as.("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Renamed\") { title } }"))
      .to eq({ "data" => { "editTimelineItem" => { "title" => "Renamed" } } })
    expect(gql_as.("mutation($id: ID!) { deleteTimelineItem(id: $id) }").dig("errors")).to be_nil
    expect(TimelineItem.exists?(item.id)).to be(false)
  end

  it "doesn't let someone outside the household edit or delete it" do
    post "/graphql",
      params: { query: "mutation($id: ID!) { editTimelineItem(id: $id, title: \"Renamed\") { id } }", variables: { id: item.id } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(outsider)}" },
      as: :json

    expect(response.parsed_body.dig("errors", 0, "message")).to eq("Not found")
    expect(item.reload.title).not_to eq("Renamed")
  end
end

RSpec.describe "GraphQL undoCompleteTimelineItem", type: :request do
  let(:household) { create(:household) }
  let(:member) { create(:user, household: household, households: [ household ]) }
  let(:outsider) { create(:user, households: [ create(:household) ]) }
  let(:before_last) { Time.utc(2026, 2, 1, 12) }
  let(:before_due) { Time.utc(2026, 2, 8, 12) }
  let!(:item) do
    create(:timeline_item, household:, schedule: { "every" => 1, "unit" => "weeks" },
      last_completed_at: before_last, next_due_at: before_due)
  end

  def gql(query, as: member, **variables)
    post "/graphql", params: { query:, variables: { id: item.id, **variables } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def complete = gql("mutation($id: ID!) { completeTimelineItem(id: $id) { lastCompletedAt } }").dig("data", "completeTimelineItem", "lastCompletedAt")

  def undo(completed_at, as: member, last: before_last.iso8601, due: before_due.iso8601)
    gql("mutation($id: ID!, $c: ISO8601DateTime!, $l: ISO8601DateTime, $n: ISO8601DateTime) " \
      "{ undoCompleteTimelineItem(id: $id, completedAt: $c, lastCompletedAt: $l, nextDueAt: $n) { lastCompletedAt nextDueAt } }",
      as:, c: completed_at, l: last, n: due)
  end

  it "puts the dates back as they were" do
    expect(undo(complete).dig("data", "undoCompleteTimelineItem"))
      .to eq("lastCompletedAt" => before_last.iso8601, "nextDueAt" => before_due.iso8601)
    expect(item.reload).to have_attributes(last_completed_at: before_last, next_due_at: before_due)
  end

  it "takes back the first completion of a never-done task" do
    item.update!(last_completed_at: nil, next_due_at: nil)

    undo(complete, last: nil, due: nil)

    expect(item.reload).to have_attributes(last_completed_at: nil, next_due_at: nil)
  end

  it "refuses once it's been completed again since" do
    completed_at = complete
    travel_to(1.minute.from_now) { complete }

    expect(undo(completed_at).dig("errors", 0, "message")).to eq("It's been marked done again since")
    expect(item.reload.last_completed_at).to be > before_last
  end

  it "refuses someone outside the household" do
    expect(undo(complete, as: outsider).dig("errors", 0, "message")).to eq("Not found")
    expect(item.reload.last_completed_at).to be > before_last
  end
end
