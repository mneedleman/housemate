require 'rails_helper'

RSpec.describe "GraphQL schedules", type: :request do
  let(:user) { create(:user) }

  def gql(query, variables = {}, as: user)
    post "/graphql",
      params: { query:, variables: },
      headers: as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {},
      as: :json
    response.parsed_body
  end

  describe "schedulePresets" do
    let(:query) { "query($d: ISO8601Date!) { schedulePresets(date: $d) { label schedule { every unit weekdays days weekdaysOfMonth { week weekday } dates } } }" }

    it "offers schedules for the date, most likely first, ending with a one-off" do
      presets = gql(query, { d: "2027-01-11" }).dig("data", "schedulePresets")

      expect(presets.map { |preset| preset["label"] }).to eq([ "Every Monday", "Every 2 weeks on Monday", "Monthly on the 11th",
        "Monthly on the second Monday", "Yearly on January 11", "Never (do it once)" ])
      expect(presets[3]["schedule"]).to include("unit" => "months", "weekdaysOfMonth" => [ { "week" => 2, "weekday" => 1 } ])
      expect(presets.last["schedule"]).to be_nil
    end

    it "needs you to be signed in" do
      expect(gql(query, { d: "2027-01-11" }, as: nil)["errors"]).to be_present
    end
  end

  describe "scheduleLabel" do
    let(:query) { "query($s: ScheduleInput!) { scheduleLabel(schedule: $s) }" }

    it "says how a schedule reads" do
      body = gql(query, { s: { every: 1, unit: "years", dates: [ "12-10", "04-10" ] } })

      expect(body.dig("data", "scheduleLabel")).to eq("Yearly on Apr 10 and Dec 10")
    end

    it "refuses one that isn't valid, saying why" do
      body = gql(query, { s: { every: 1, unit: "months", days: [ 1 ], weekdaysOfMonth: [ { week: 1, weekday: 6 } ] } })

      expect(body.dig("errors", 0, "message")).to eq("Schedule can be on days of the month or on weekdays in the month, not both")
    end
  end
end
