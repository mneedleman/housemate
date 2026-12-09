require 'rails_helper'

RSpec.describe "GraphQL timelineItems", type: :request do
  let(:household) { create(:household) }
  let(:user) { create(:user, household: household) }
  let!(:item) { create(:timeline_item, user: user, household: household) }
  let(:token) { AuthToken.encode(user) }

  def run_query(fields)
    post "/graphql",
      params: { query: "{ timelineItems { id #{fields} } }" },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json
    response.parsed_body
  end

  it "resolves nextDueAt for every field the schema declares" do
    body = run_query("nextDueAt")

    expect(body["errors"]).to be_nil
    expect(body.dig("data", "timelineItems", 0)).to have_key("nextDueAt")
  end

  it "returns null nextDueAt for an item that has never been completed" do
    body = run_query("nextDueAt")

    expect(body.dig("data", "timelineItems", 0, "nextDueAt")).to be_nil
  end

  context "when the item has been completed and has a frequency" do
    let!(:item) do
      create(:timeline_item, user: user, household: household,
        last_completed_at: Time.utc(2026, 1, 10), frequency_value: 2, frequency_unit: :weeks)
    end

    it "is due one interval after the last completion" do
      body = run_query("nextDueAt")

      expect(Time.iso8601(body.dig("data", "timelineItems", 0, "nextDueAt"))).to eq(Time.utc(2026, 1, 24))
    end
  end

  it "creates an item with a chosen first due date" do
    post "/graphql",
      params: {
        query: "mutation($d: ISO8601DateTime) { createTimelineItem(title: \"Water plants\", frequencyValue: 1, frequencyUnit: weeks, nextDueAt: $d) { nextDueAt } }",
        variables: { d: "2026-02-01T00:00:00Z" }
      },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json

    expect(response.parsed_body.dig("data", "createTimelineItem", "nextDueAt")).to eq("2026-02-01T00:00:00Z")
  end

  # frequencyUnit reads back as "week" when the value is 1, and clients send it back as is
  it "accepts a singular frequency unit" do
    post "/graphql",
      params: { query: "mutation { createTimelineItem(title: \"Water plants\", frequencyValue: 1, frequencyUnit: week) { frequencyUnit } }" },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json

    expect(response.parsed_body["errors"]).to be_nil
    expect(TimelineItem.last).to be_weeks
  end

  describe "editing the next due date" do
    let(:user) { create(:user, household: household, households: [ household ]) }
    let!(:item) do
      create(:timeline_item, user: user, household: household,
        last_completed_at: Time.utc(2026, 1, 10), frequency_value: 1, frequency_unit: :weeks)
    end

    def edit(args, variables = {})
      post "/graphql",
        params: { query: "mutation($id: ID!#{', $d: ISO8601DateTime' if args.present?}) { editTimelineItem(id: $id, title: \"Renamed\"#{args}) { nextDueAt } }",
          variables: { id: item.id, **variables } },
        headers: { "Authorization" => "Bearer #{token}" },
        as: :json
      response.parsed_body.dig("data", "editTimelineItem", "nextDueAt")
    end

    it "sets it" do
      expect(edit(", nextDueAt: $d", d: "2026-01-12T00:00:00Z")).to eq("2026-01-12T00:00:00Z")
    end

    it "keeps a chosen date through unrelated edits" do
      edit(", nextDueAt: $d", d: "2026-01-12T00:00:00Z")

      expect(edit("")).to eq("2026-01-12T00:00:00Z")
    end

    it "clears it with null" do
      expect(edit(", nextDueAt: $d", d: nil)).to be_nil
      expect(item.reload.next_due_at).to be_nil
    end
  end

  describe "due times and chosen days" do
    let(:user) { create(:user, household: household, households: [ household ]) }

    def gql(query, **variables)
      post "/graphql", params: { query:, variables: }, headers: { "Authorization" => "Bearer #{token}" }, as: :json
      response.parsed_body
    end

    let(:fields) { "nextDueAt dueTime repeatDays timeZone" }

    it "creates a task due on weekdays at a time" do
      body = travel_to(Time.utc(2026, 1, 17, 15)) do
        gql("mutation { createTimelineItem(title: \"Walk the dog\", frequencyValue: 1, frequencyUnit: weeks, " \
          "dueTime: \"08:00\", repeatDays: [1, 2, 3, 4, 5], timeZone: \"America/New_York\") { #{fields} } }")
      end

      expect(body.dig("data", "createTimelineItem")).to eq(
        "nextDueAt" => "2026-01-19T13:00:00Z", "dueTime" => "08:00", "repeatDays" => [ 1, 2, 3, 4, 5 ],
        "timeZone" => "America/New_York"
      )
    end

    it "defaults to your time zone" do
      user.update!(time_zone: "Europe/London")

      body = gql("mutation { createTimelineItem(title: \"Bins\", dueTime: \"19:00\") { timeZone } }")

      expect(body.dig("data", "createTimelineItem", "timeZone")).to eq("Europe/London")
    end

    it "clears the time with null and keeps the days when they're left out" do
      item.update!(frequency_value: 1, frequency_unit: :weeks, repeat_days: [ 2 ], due_time: "09:00")

      body = gql("mutation($t: String) { editTimelineItem(id: #{item.id}, title: \"Foo\", dueTime: $t) { #{fields} } }", t: nil)

      expect(body["errors"]).to be_nil
      expect(body.dig("data", "editTimelineItem")).to include("dueTime" => nil, "repeatDays" => [ 2 ])
    end

    it "refuses chosen days for a task that doesn't repeat weekly" do
      body = gql("mutation { createTimelineItem(title: \"Rent\", frequencyValue: 1, frequencyUnit: months, repeatDays: [1]) { id } }")

      expect(body["errors"].first["message"]).to include("weekly")
    end
  end

  it "no longer exposes color" do
    body = run_query("color")

    expect(body["errors"].first["message"]).to include("Field 'color' doesn't exist")
  end
end
