require 'rails_helper'
require_relative '../../support/task_history'

RSpec.describe "GraphQL suggestions", type: :request do
  include TaskHistory

  let(:now) { Time.utc(2026, 6, 1, 12) }
  let(:household) { create(:household) }
  let(:user) { create(:user, household:, households: [ household ], created_at: now - 10.weeks, last_seen_at: now - 1.day) }
  let(:housemate) { create(:user, household:, households: [ household ], created_at: now - 10.weeks) }
  let(:item) do
    create(:timeline_item, household:, user:, title: "Bins", assignee: user, schedule: { "every" => 1, "unit" => "weeks" },
      last_completed_at: now - 3.days, next_due_at: now + 4.days)
  end

  around { |example| travel_to(now) { example.run } }

  def gql(query, as: user, **variables)
    post "/graphql", params: { query:, variables: },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def offer_repeat_less_often
    candidate = Suggestions::Candidate.new(kind: "repeat_less_often", household:, item:, score: 0.6,
      evidence: { "put_off" => 3, "actions" => 5 }, change: { "task" => { "schedule" => { "every" => 2, "unit" => "weeks" } } })
    Suggestions::Generator.offer!(Suggestions::Context.new(user, now:), candidate)
  end

  SUGGESTION = "{ id title detail actionLabel appliedMessage undoable turnsOnPush timelineItem { id repeatLabel } }"

  describe "suggestion" do
    it "is the one to show you now" do
      suggestion = offer_repeat_less_often

      expect(gql("{ suggestion #{SUGGESTION} }").dig("data", "suggestion")).to eq(
        "id" => suggestion.id.to_s,
        "title" => "Repeat “Bins” every 2 weeks?",
        "detail" => "It's been snoozed or skipped 3 of the last 5 times. Repeating it less often may fit better.",
        "actionLabel" => "Repeat every 2 weeks",
        "appliedMessage" => "“Bins” now repeats every 2 weeks",
        "undoable" => true,
        "turnsOnPush" => false,
        "timelineItem" => { "id" => item.id.to_s, "repeatLabel" => "A week after it's done" }
      )
    end

    it "is only ever yours" do
      offer_repeat_less_often

      expect(gql("{ suggestion { id } }", as: housemate).dig("data", "suggestion")).to be_nil
    end

    it "is hidden while you've turned suggestions off, and in shadow mode" do
      offer_repeat_less_often
      expect(gql("mutation { updateSettings(suggestionsEnabled: false) { suggestionsEnabled } }")
        .dig("data", "updateSettings", "suggestionsEnabled")).to be(false)
      expect(gql("{ suggestion { id } }").dig("data", "suggestion")).to be_nil

      user.update!(suggestions_enabled: true)
      offer_repeat_less_often
      allow(Suggestions).to receive(:mode).and_return("shadow")
      expect(gql("{ suggestion { id } }").dig("data", "suggestion")).to be_nil
    end
  end

  describe "markSuggestionShown" do
    let(:mark) { "mutation($id: ID!) { markSuggestionShown(id: $id) }" }

    it "notes when it's first on screen" do
      suggestion = offer_repeat_less_often

      expect(gql(mark, id: suggestion.id).dig("data", "markSuggestionShown")).to be(true)
      expect(suggestion.reload.shown_at).to eq(now)
    end

    it "keeps other people's suggestions out of reach" do
      suggestion = offer_repeat_less_often

      expect(gql(mark, as: housemate, id: suggestion.id).dig("errors", 0, "message")).to eq("Not found")
      expect(suggestion.reload.shown_at).to be_nil
    end
  end

  describe "applySuggestion" do
    it "makes the change and can be undone" do
      suggestion = offer_repeat_less_often

      body = gql("mutation($id: ID!) { applySuggestion(id: $id) { status timelineItem { repeatLabel } } }", id: suggestion.id)
      expect(body.dig("data", "applySuggestion")).to eq("status" => "applied", "timelineItem" => { "repeatLabel" => "2 weeks after it's done" })

      body = gql("mutation($id: ID!) { undoSuggestion(id: $id) { status timelineItem { repeatLabel } } }", id: suggestion.id)
      expect(body.dig("data", "undoSuggestion")).to eq("status" => "undone", "timelineItem" => { "repeatLabel" => "A week after it's done" })
    end

    it "is refused, and takes the suggestion back, once the task's changed since" do
      suggestion = offer_repeat_less_often
      item.update!(schedule: { "every" => 4, "unit" => "weeks" })

      body = gql("mutation($id: ID!) { applySuggestion(id: $id) { status } }", id: suggestion.id)
      expect(body.dig("errors", 0, "message")).to eq("That's changed since it was suggested")
      expect(suggestion.reload.status).to eq("expired")
    end

    it "keeps other people's suggestions out of reach" do
      suggestion = offer_repeat_less_often

      body = gql("mutation($id: ID!) { applySuggestion(id: $id) { status } }", as: housemate, id: suggestion.id)
      expect(body.dig("errors", 0, "message")).to eq("Not found")
      expect(item.reload.schedule.every).to eq(1)
    end
  end

  describe "dismissSuggestion" do
    it "turns it down for good" do
      suggestion = offer_repeat_less_often

      expect(gql("mutation($id: ID!) { dismissSuggestion(id: $id, forever: true) }", id: suggestion.id)
        .dig("data", "dismissSuggestion")).to be(true)
      expect(suggestion.reload.status).to eq("declined")
    end
  end

  describe "on the spot" do
    let(:snooze) do
      "mutation($id: ID!, $to: ISO8601DateTime!) { snoozeTimelineItem(id: $id, snoozedUntil: $to) { suggestion #{SUGGESTION} } }"
    end

    it "offers a change with the third snooze in a row" do
      [ 3, 2 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }

      suggestion = gql(snooze, id: item.id, to: (now + 6.days).iso8601).dig("data", "snoozeTimelineItem", "suggestion")
      expect(suggestion).to include("title" => "Repeat “Bins” every 2 weeks?",
        "detail" => "That's 3 times in a row it's been put off. Repeating it less often may fit better.")
    end

    it "is only in a mutation's response, never in a query" do
      [ 3, 2 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }
      gql(snooze, id: item.id, to: (now + 6.days).iso8601)

      expect(Suggestion.pending.where(timeline_item: item)).to exist
      expect(gql("{ timelineItems { id suggestion { id } } }").dig("data", "timelineItems", 0, "suggestion")).to be_nil
    end

    it "offers nothing when it was done in between" do
      snoozed(item, at: now - 3.weeks)
      done(item, at: now - 2.weeks)
      snoozed(item, at: now - 1.week)

      expect(gql(snooze, id: item.id, to: (now + 6.days).iso8601).dig("data", "snoozeTimelineItem", "suggestion")).to be_nil
    end

    it "still snoozes the task when offering a change fails" do
      [ 3, 2 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }
      allow(Suggestions::OnTheSpot).to receive(:check!).and_raise("boom")
      allow(Sentry).to receive(:capture_exception)

      body = gql(snooze, id: item.id, to: (now + 6.days).iso8601)
      expect(body["errors"]).to be_nil
      expect(item.reload.next_due_at).to eq(now + 6.days)
      expect(Sentry).to have_received(:capture_exception)
    end

    it "offers nothing about someone else's task" do
      [ 3, 2 ].each { |weeks| snoozed(item, at: now - weeks.weeks, by: housemate) }

      expect(gql(snooze, as: housemate, id: item.id, to: (now + 6.days).iso8601)
        .dig("data", "snoozeTimelineItem", "suggestion")).to be_nil
      expect(Suggestion.count).to eq(0)
    end
  end

  describe "coming back" do
    it "notes the visit, and offers a fresh start after being away with tasks piling up" do
      user.update!(last_seen_at: now - 20.days)
      3.times do |n|
        create(:timeline_item, household:, user:, title: "Task #{n}", assignee: user, schedule: { "every" => 1, "unit" => "weeks" }, next_due_at: now - (n + 1).days)
      end

      title = gql("{ suggestion { title detail } }").dig("data", "suggestion", "title")
      expect(title).to eq("Skip 3 tasks and start fresh?")
      expect(user.reload.last_seen_at).to eq(now)
    end
  end

  describe "coming back, when offering a fresh start fails" do
    it "still answers the request, and reports it" do
      user.update!(last_seen_at: now - 20.days)
      allow(Suggestions::Generator).to receive(:welcome_back!).and_raise("boom")
      allow(Sentry).to receive(:capture_exception)

      body = gql("{ currentUser { id } }")
      expect(body["errors"]).to be_nil
      expect(body.dig("data", "currentUser", "id")).to eq(user.id.to_s)
      expect(Sentry).to have_received(:capture_exception)
    end
  end

  it "records who completed a task" do
    gql("mutation($id: ID!) { completeTimelineItem(id: $id) { id } }", as: housemate, id: item.id)

    expect(item.timeline_item_instances.sole).to have_attributes(user: housemate, assignee_ids: [ user.id ])
  end
end
