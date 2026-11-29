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

  it "no longer exposes color" do
    body = run_query("color")

    expect(body["errors"].first["message"]).to include("Field 'color' doesn't exist")
  end
end
