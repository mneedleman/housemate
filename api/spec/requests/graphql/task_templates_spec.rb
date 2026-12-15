require 'rails_helper'

RSpec.describe "GraphQL task templates", type: :request do
  let(:household) { create(:household) }
  let(:user) { create(:user, household: household, households: [ household ], time_zone: "America/Chicago") }
  let(:housemate) { create(:user, household: household, households: [ household ]) }

  def gql(query, variables = {}, as: user)
    post "/graphql",
      params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  def add(*ids, as: user)
    gql("mutation($ids: [ID!]!) { addTaskTemplates(templateIds: $ids) { id title schedule { every unit days } body private assignees { id } nextDueAt } }",
      { ids: }, as:)
  end

  describe "taskTemplates" do
    let(:query) { "{ taskTemplates { id category title schedule { every unit days label } body inHousehold } }" }

    it "lists them all, in order, with their repeats" do
      templates = gql(query).dig("data", "taskTemplates")

      expect(templates.map { |t| t["id"] }).to eq(TaskTemplates::ALL.map(&:id))
      expect(templates).to include(include("id" => "replace_hvac_filter", "title" => "Replace the HVAC filter",
        "schedule" => { "every" => 3, "unit" => "months", "days" => [ 1 ], "label" => "Every 3 months on the 1st" },
        "category" => "Filters and safety"))
    end

    it "says which the current household already has, ignoring case" do
      create(:timeline_item, user: housemate, household:, title: "vacuum")
      create(:timeline_item, user: housemate, household:, title: "Mow the lawn", private: true)

      templates = gql(query).dig("data", "taskTemplates").index_by { |t| t["id"] }

      expect(templates["vacuum"]["inHousehold"]).to be(true)
      # A housemate's private task isn't one you can see
      expect(templates["mow_lawn"]["inHousehold"]).to be(false)
      expect(templates["dust"]["inHousehold"]).to be(false)
    end

    it "needs you to be signed in" do
      post "/graphql", params: { query: }, as: :json

      expect(response.parsed_body["errors"]).to be_present
    end
  end

  describe "addTaskTemplates" do
    it "adds a shared, unassigned task for each, unscheduled unless it's on set days" do
      body = travel_to(Time.utc(2026, 12, 15, 15)) { add("vacuum", "replace_hvac_filter") }

      expect(body["errors"]).to be_nil
      added = body.dig("data", "addTaskTemplates")
      expect(added.map { |t| t["title"] }).to eq([ "Vacuum", "Replace the HVAC filter" ])
      expect(added.first).to include("nextDueAt" => nil)
      expect(added.last).to include("schedule" => { "every" => 3, "unit" => "months", "days" => [ 1 ] }, "private" => false,
        "assignees" => [], "nextDueAt" => "2027-01-01T06:00:00Z")
      expect(added.last["body"]).to start_with("Every 1 to 3 months")

      item = household.timeline_items.find_by!(title: "Vacuum")
      expect(item).to have_attributes(schedule: Schedule.new(every: 1, unit: "weeks"), user: user, time_zone: "America/Chicago")
    end

    it "leaves out ones the household already has, and repeats" do
      create(:timeline_item, user: housemate, household:, title: "VACUUM")

      added = add("vacuum", "dust", "dust").dig("data", "addTaskTemplates")

      expect(added.map { |t| t["title"] }).to eq([ "Dust" ])
      expect(household.timeline_items.where(title: "Dust").count).to eq(1)
    end

    it "adds none if any id is unknown" do
      body = add("vacuum", "nope")

      expect(body.dig("errors", 0, "message")).to eq("There's no task template with id nope")
      expect(household.timeline_items).to be_empty
    end

    it "needs at least one" do
      expect(add.dig("errors", 0, "message")).to eq("Choose at least one task")
    end

    it "needs a current household" do
      user.update!(household: nil)

      expect(add("vacuum").dig("errors", 0, "message")).to eq("Switch to a household first")
    end
  end
end
