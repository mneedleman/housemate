require 'rails_helper'

# The same mutation sent twice (a double tap, a retry after a dropped response, or two housemates
# at once) mustn't do the thing twice
RSpec.describe "GraphQL mutations sent twice", type: :request do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann", household:, households: [ household ]) }
  let(:ben) { create(:user, name: "Ben", household:, households: [ household ]) }
  let(:due) { Time.utc(2026, 3, 3, 12) }
  let!(:item) do
    create(:timeline_item, household:, user: ann, schedule: { "every" => 1, "unit" => "weeks" },
      last_completed_at: due - 1.week, next_due_at: due)
  end

  around { |example| travel_to(Time.utc(2026, 3, 2, 9)) { example.run } }

  def gql(query, as: ann, **variables)
    post "/graphql", params: { query:, variables: }, headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  def complete(as: ann, **seen)
    gql("mutation($id: ID!, $n: ISO8601DateTime) { completeTimelineItem(id: $id, nextDueAt: $n) { lastCompletedAt nextDueAt assignees { name } } }",
      as:, id: item.id, **(seen.key?(:n) ? { n: seen[:n]&.iso8601 } : {}))
  end

  describe "createTimelineItem" do
    def create_item(request_id, as: ann, title: "Buy a lamp")
      gql("mutation($t: String!, $r: String) { createTimelineItem(title: $t, requestId: $r) { id title } }",
        as:, t: title, r: request_id).dig("data", "createTimelineItem")
    end

    it "adds a one-off once when the same request is sent again" do
      first = create_item("req-1")
      expect(create_item("req-1", title: "Changed meanwhile")).to eq(first)
      expect(TimelineItem.where(title: "Buy a lamp").count).to eq(1)
    end

    it "returns what it added even if that's been deleted since" do
      first = create_item("req-1")
      TimelineItem.find(first["id"]).destroy!

      expect(create_item("req-1")).to eq(first)
      expect(TimelineItem.with_deleted.where(title: "Buy a lamp").count).to eq(1)
    end

    it "keeps each person's ids apart, and adds as usual without one" do
      create_item("req-1")
      create_item("req-1", as: ben)
      create_item(nil)
      create_item(nil)

      expect(TimelineItem.where(title: "Buy a lamp").count).to eq(4)
    end

    it "returns the one added by the same request at the same moment" do
      first = create_item("req-1")
      # As if the lookup missed it: the unique index then catches the second
      allow(TimelineItem).to receive(:with_deleted).and_wrap_original do |original|
        allow(TimelineItem).to receive(:with_deleted).and_call_original
        original.call.none
      end

      expect(create_item("req-1")).to eq(first)
    end
  end

  describe "completeTimelineItem" do
    it "completes once when two people mark the same due date done" do
      expect(complete(n: due)["errors"]).to be_nil
      expect(complete(as: ben, n: due).dig("errors", 0, "message")).to eq("It's changed since you last saw it. Have another look.")

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 3, 9, 9))
      expect(item.timeline_item_instances.count).to eq(1)
    end

    it "doesn't pass a rotation on twice" do
      item.rotate_between!([ ann.id, ben.id ])
      complete(n: due)
      complete(as: ben, n: due)

      expect(item.reload.assignee_id).to eq(ben.id)
    end

    it "checks a task with no due date yet against null" do
      item.update!(next_due_at: nil, last_completed_at: nil)

      expect(complete(n: nil)["errors"]).to be_nil
      expect(complete(n: nil).dig("errors", 0, "message")).to match(/changed since/)
    end

    it "doesn't check without one, for older apps" do
      complete
      expect(complete["errors"]).to be_nil
      expect(item.timeline_item_instances.count).to eq(2)
    end

    it "refuses a one-off that's already done, either way" do
      item.update!(schedule: nil)
      complete

      expect(complete.dig("errors", 0, "message")).to eq("It's already been marked done")
      expect(item.timeline_item_instances.count).to eq(1)
    end
  end

  describe "undoing a completion" do
    def undo(completed_at)
      gql("mutation($id: ID!, $c: ISO8601DateTime!, $l: ISO8601DateTime, $n: ISO8601DateTime) " \
        "{ undoCompleteTimelineItem(id: $id, completedAt: $c, lastCompletedAt: $l, nextDueAt: $n) { nextDueAt } }",
        id: item.id, c: completed_at, l: (due - 1.week).iso8601, n: due.iso8601)
    end

    it "takes it back once, and leaves it be the second time" do
      item.rotate_between!([ ann.id, ben.id ])
      completed_at = complete(n: due).dig("data", "completeTimelineItem", "lastCompletedAt")

      expect(undo(completed_at)["errors"]).to be_nil
      expect(undo(completed_at)["errors"]).to be_nil
      expect(item.reload).to have_attributes(next_due_at: due, assignee_id: ann.id)
      expect(item.rotation.completion_count).to eq(0)
    end
  end

  describe "skipping" do
    def skip(as: ann, n: due)
      gql("mutation($id: ID!, $n: ISO8601DateTime) { skipTimelineItem(id: $id, nextDueAt: $n) { nextDueAt } }",
        as:, id: item.id, n: n.iso8601)
    end

    def undo_skip
      gql("mutation($id: ID!, $s: ISO8601DateTime!, $n: ISO8601DateTime!) { undoSkipTimelineItem(id: $id, skippedUntil: $s, nextDueAt: $n) { nextDueAt } }",
        id: item.id, s: (due + 1.week).iso8601, n: due.iso8601)
    end

    it "skips only the due date they saw" do
      skip
      expect(skip(as: ben).dig("errors", 0, "message")).to match(/changed since/)
      expect(item.reload.next_due_at).to eq(due + 1.week)
    end

    it "undoes once, and leaves it be the second time" do
      skip
      undo_skip
      expect(undo_skip["errors"]).to be_nil
      expect(item.reload.next_due_at).to eq(due)
      expect(item.timeline_item_instances.count).to eq(0)
    end
  end

  describe "snoozing" do
    def snooze(to)
      gql("mutation($id: ID!, $t: ISO8601DateTime!) { snoozeTimelineItem(id: $id, snoozedUntil: $t) { nextDueAt } }",
        id: item.id, t: to.iso8601)
    end

    def undo_snooze(to)
      gql("mutation($id: ID!, $s: ISO8601DateTime!, $n: ISO8601DateTime!) { undoSnoozeTimelineItem(id: $id, snoozedUntil: $s, nextDueAt: $n) { nextDueAt } }",
        id: item.id, s: to.iso8601, n: due.iso8601)
    end

    it "snoozes once to the same date" do
      later = due + 3.days
      snooze(later)

      expect(snooze(later)["errors"]).to be_nil
      expect(item.reload.next_due_at).to eq(later)
      expect(item.timeline_item_instances.count).to eq(1)
    end

    it "undoes once, and leaves it be the second time" do
      later = due + 3.days
      snooze(later)
      undo_snooze(later)

      expect(undo_snooze(later)["errors"]).to be_nil
      expect(item.reload.next_due_at).to eq(due)
    end
  end

  describe "the shopping list" do
    let(:set_bought) { "mutation($id: ID!, $b: Boolean!) { setShoppingItemBought(id: $id, bought: $b) { boughtBy { name } } }" }

    it "keeps whoever ticked it off first" do
      milk = household.shopping_items.create!(name: "Milk", user: ann)
      gql(set_bought, id: milk.id, b: true)
      gql(set_bought, as: ben, id: milk.id, b: true)

      expect(milk.reload.bought_by).to eq(ann)
    end
  end

  describe "accepting an invitation" do
    let(:cat) { create(:user, email: "cat@example.com") }
    let(:invitation) { household.invitations.create!(email: "cat@example.com", inviter: ann) }

    def accept(as: cat)
      gql("mutation($t: String!) { acceptInvitation(token: $t) { name } }", as:, t: invitation.token)
    end

    it "lets them open the link again once they've joined" do
      accept
      expect(accept.dig("data", "acceptInvitation", "name")).to eq(household.name)
      expect(household.users.where(id: cat.id).count).to eq(1)
    end

    it "is used up once they've left" do
      accept
      household.users.delete(cat)

      expect(accept.dig("errors", 0, "message")).to eq("This invitation has already been used")
    end

    it "can't be used by someone else after" do
      accept
      kit = create(:user, email: "kit@example.com")

      expect(accept(as: kit).dig("errors", 0, "message")).to eq("This invitation has already been used")
    end
  end
end
