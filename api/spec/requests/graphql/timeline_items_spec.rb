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
        last_completed_at: Time.utc(2026, 1, 10), schedule: { "every" => 2, "unit" => "weeks" })
    end

    it "is due one interval after the last completion" do
      body = run_query("nextDueAt")

      expect(Time.iso8601(body.dig("data", "timelineItems", 0, "nextDueAt"))).to eq(Time.utc(2026, 1, 24))
    end
  end

  it "creates an item with a chosen first due date" do
    post "/graphql",
      params: {
        query: "mutation($d: ISO8601DateTime) { createTimelineItem(title: \"Water plants\", schedule: { every: 1, unit: weeks }, nextDueAt: $d) { nextDueAt } }",
        variables: { d: "2026-02-01T00:00:00Z" }
      },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json

    expect(response.parsed_body.dig("data", "createTimelineItem", "nextDueAt")).to eq("2026-02-01T00:00:00Z")
  end

  it "reads back its schedule, and how it repeats in words" do
    post "/graphql",
      params: { query: "mutation { createTimelineItem(title: \"Water plants\", schedule: { every: 2, unit: weeks }) " \
        "{ schedule { every unit weekdays onSetDays } repeatLabel oneOff } }" },
      headers: { "Authorization" => "Bearer #{token}" },
      as: :json

    expect(response.parsed_body.dig("data", "createTimelineItem")).to eq(
      "schedule" => { "every" => 2, "unit" => "weeks", "weekdays" => [], "onSetDays" => false },
      "repeatLabel" => "2 weeks after it's done", "oneOff" => false
    )
  end

  describe "editing the next due date" do
    let(:user) { create(:user, household: household, households: [ household ]) }
    let!(:item) do
      create(:timeline_item, user: user, household: household,
        last_completed_at: Time.utc(2026, 1, 10), schedule: { "every" => 1, "unit" => "weeks" })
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

  describe "chosen days" do
    let(:user) { create(:user, household: household, households: [ household ]) }

    def gql(query, **variables)
      post "/graphql", params: { query:, variables: }, headers: { "Authorization" => "Bearer #{token}" }, as: :json
      response.parsed_body
    end

    let(:fields) { "nextDueAt schedule { weekdays } timeZone" }

    it "creates a task due on weekdays, from the start of the next one in its time zone" do
      body = travel_to(Time.utc(2026, 1, 17, 15)) do
        gql("mutation { createTimelineItem(title: \"Walk the dog\", schedule: { every: 1, unit: weeks, weekdays: [1, 2, 3, 4, 5] }, " \
          "timeZone: \"America/New_York\") { #{fields} } }")
      end

      expect(body.dig("data", "createTimelineItem")).to eq(
        "nextDueAt" => "2026-01-19T05:00:00Z", "schedule" => { "weekdays" => [ 1, 2, 3, 4, 5 ] },
        "timeZone" => "America/New_York"
      )
    end

    it "creates a task due monthly on the second Monday, and yearly on dates" do
      monthly, yearly = travel_to(Time.utc(2026, 12, 15, 15)) do
        [ gql("mutation { createTimelineItem(title: \"Deep clean\", timeZone: \"UTC\", " \
            "schedule: { every: 1, unit: months, weekdaysOfMonth: [{ week: 2, weekday: 1 }] }) { nextDueAt repeatLabel } }"),
          gql("mutation { createTimelineItem(title: \"Smoke alarms\", timeZone: \"UTC\", " \
            "schedule: { every: 1, unit: years, dates: [\"12-10\", \"04-10\"] }) { nextDueAt repeatLabel schedule { dates } } }") ]
      end

      expect(monthly.dig("data", "createTimelineItem")).to eq("nextDueAt" => "2027-01-11T00:00:00Z", "repeatLabel" => "Monthly on the second Monday")
      expect(yearly.dig("data", "createTimelineItem")).to eq("nextDueAt" => "2027-04-10T00:00:00Z",
        "repeatLabel" => "Yearly on Apr 10 and Dec 10", "schedule" => { "dates" => [ "04-10", "12-10" ] })
    end

    it "makes it a one-off with a null schedule, and keeps the schedule when it's left out" do
      kept = gql("mutation { editTimelineItem(id: #{item.id}, title: \"Foo\") { oneOff } }")
      expect(kept.dig("data", "editTimelineItem", "oneOff")).to be(false)

      one_off = gql("mutation($s: ScheduleInput) { editTimelineItem(id: #{item.id}, title: \"Foo\", schedule: $s) { oneOff repeatLabel } }", s: nil)
      expect(one_off.dig("data", "editTimelineItem")).to eq("oneOff" => true, "repeatLabel" => "One-off")
    end

    it "defaults to your time zone" do
      user.update!(time_zone: "Europe/London")

      body = gql("mutation { createTimelineItem(title: \"Bins\") { timeZone } }")

      expect(body.dig("data", "createTimelineItem", "timeZone")).to eq("Europe/London")
    end

    it "keeps the days when they're left out" do
      item.update!(schedule: { "every" => 1, "unit" => "weeks", "weekdays" => [ 2 ] })

      body = gql("mutation { editTimelineItem(id: #{item.id}, title: \"Foo\") { #{fields} } }")

      expect(body["errors"]).to be_nil
      expect(body.dig("data", "editTimelineItem")).to include("schedule" => { "weekdays" => [ 2 ] })
    end

    # Apps loaded before due times were removed still send and ask for dueTime
    it "ignores a due time from an older app, and gives null for it" do
      created = gql("mutation { createTimelineItem(title: \"Bins\", dueTime: \"19:00\") { id dueTime } }")
      id = created.dig("data", "createTimelineItem", "id")
      edited = gql("mutation { editTimelineItem(id: #{id}, title: \"Bins\", dueTime: \"08:00\") { dueTime } }")

      expect([ created["errors"], edited["errors"] ]).to eq([ nil, nil ])
      expect(created.dig("data", "createTimelineItem", "dueTime")).to be_nil
      expect(edited.dig("data", "editTimelineItem", "dueTime")).to be_nil
    end

    it "refuses set days that don't fit the unit, saying why" do
      body = gql("mutation { createTimelineItem(title: \"Rent\", schedule: { every: 1, unit: months, weekdays: [1] }) { id } }")

      expect(body["errors"].first["message"]).to include("can't have weekdays when it repeats in months")
    end

    it "refuses more than 12 yearly dates" do
      dates = (1..12).map { |month| "\"#{format('%02d', month)}-01\"" }.push("\"06-15\"").join(", ")
      body = gql("mutation { createTimelineItem(title: \"Too many\", schedule: { every: 1, unit: years, dates: [#{dates}] }) { id } }")

      expect(body["errors"].first["message"]).to include("12 dates at most")
    end
  end

  it "no longer exposes color" do
    body = run_query("color")

    expect(body["errors"].first["message"]).to include("Field 'color' doesn't exist")
  end
end
