require 'rails_helper'
require_relative '../support/task_history'

# == Schema Information
#
# Table name: suggestions
#
#  id               :bigint           not null, primary key
#  acted_at         :datetime
#  change           :jsonb            not null
#  evidence         :jsonb            not null
#  features         :jsonb            not null
#  kind             :string           not null
#  outcome          :jsonb
#  previous         :jsonb            not null
#  score            :float            default(0.0), not null
#  shown_at         :datetime
#  status           :string           default("pending"), not null
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  household_id     :bigint           not null
#  timeline_item_id :bigint
#  user_id          :bigint           not null
#
# Indexes
#
#  index_suggestions_on_household_id        (household_id)
#  index_suggestions_on_timeline_item_id    (timeline_item_id)
#  index_suggestions_on_user_id_and_status  (user_id,status)
#  index_suggestions_one_pending            (user_id, kind, COALESCE(timeline_item_id, (0)::bigint)) UNIQUE WHERE ((status)::text = 'pending'::text)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
RSpec.describe Suggestion, type: :model do
  include TaskHistory

  let(:now) { Time.utc(2026, 6, 1, 12) }
  let(:household) { create(:household, name: "Flat") }
  let(:user) { create(:user, household:, households: [ household ], created_at: now - 10.weeks) }
  let(:housemate) { create(:user, household:, households: [ household ], created_at: now - 10.weeks) }
  let(:item) do
    create(:timeline_item, household:, user:, title: "Bins", assignee: user, schedule: { "every" => 1, "unit" => "weeks" },
      last_completed_at: now - 3.days, next_due_at: now + 4.days)
  end

  around { |example| travel_to(now) { example.run } }

  # As Generator would offer it, with things as they are now
  def offer(kind, change:, item: nil, evidence: {}, score: 0.5)
    candidate = Suggestions::Candidate.new(kind:, household:, item:, change:, evidence:, score:)
    Suggestions::Generator.offer!(Suggestions::Context.new(user, now:), candidate)
  end

  def repeat_less_often(score: 0.5) = offer("repeat_less_often", item:, score:, evidence: { "put_off" => 3, "actions" => 5 },
    change: { "task" => { "schedule" => { "every" => 2, "unit" => "weeks" } } })

  describe "#apply! and #undo!" do
    it "changes how often a task repeats, and puts it back" do
      suggestion = repeat_less_often
      suggestion.apply!

      expect(suggestion.reload).to have_attributes(status: "applied", acted_at: now)
      expect(item.reload).to have_attributes(schedule: Schedule.new(every: 2, unit: "weeks"), next_due_at: now - 3.days + 2.weeks)

      suggestion.undo!
      expect(suggestion.reload.status).to eq("undone")
      expect(item.reload).to have_attributes(schedule: Schedule.new(every: 1, unit: "weeks"), next_due_at: now + 4.days)
    end

    it "keeps a snoozed due date when it's undone" do
      item.snooze!(to: now + 9.days)
      suggestion = repeat_less_often
      suggestion.apply!
      suggestion.undo!

      expect(item.reload.next_due_at).to eq(now + 9.days)
    end

    it "is refused once what it changes has changed since, and won't apply after that" do
      suggestion = repeat_less_often
      item.update!(schedule: { "every" => 3, "unit" => "weeks" })

      expect { suggestion.apply! }.to raise_error(Suggestions::Change::NotApplicable, "That's changed since it was suggested")
      expect(item.reload.schedule.every).to eq(3)
      expect(suggestion.applicable?).to be(false)
    end

    it "still applies after the task's been done, which only moves its due date" do
      suggestion = repeat_less_often
      item.complete!(by: user)

      expect { suggestion.apply! }.not_to raise_error
    end

    it "is refused once the task's gone to the recovery bin" do
      suggestion = repeat_less_often
      item.destroy!

      expect { suggestion.apply! }.to raise_error(Suggestions::Change::NotApplicable, "That task isn't there anymore")
    end

    it "can't be applied twice" do
      suggestion = repeat_less_often
      suggestion.apply!

      expect { suggestion.apply! }.to raise_error(Suggestion::NotPending)
    end

    it "can't be undone once the task's been done since" do
      suggestion = repeat_less_often
      suggestion.apply!
      travel 1.minute
      item.complete!(by: user)

      expect { suggestion.undo! }.to raise_error(Suggestions::Change::NotApplicable)
    end

    it "makes people take turns, and stops it again" do
      item.update!(assignee_ids: [ user.id, housemate.id ])
      suggestion = offer("take_turns_instead", item:, evidence: { "people" => 2 },
        change: { "rotation" => { "user_ids" => [ user.id, housemate.id ], "start" => user.id } })
      suggestion.apply!

      expect(item.reload.rotation.user_ids).to eq([ user.id, housemate.id ])
      expect(item.assignee_ids).to eq([ user.id ])

      suggestion.undo!
      expect(item.reload.rotation).to be_nil
      expect(item.assignee_ids).to eq([ user.id, housemate.id ])
    end

    it "changes their settings, and puts them back" do
      suggestion = offer("reminder_hour", evidence: { "usual_hour" => 18 }, change: { "user" => { "notification_hour" => 17 } })
      suggestion.apply!
      expect(user.reload.notification_hour).to eq(17)

      suggestion.undo!
      expect(user.reload.notification_hour).to eq(9)
    end

    it "unmutes a household, and mutes it again" do
      user.household_memberships.update_all(reminders_muted: true)
      suggestion = offer("unmute_household", evidence: { "late_tasks" => 2 }, change: { "membership" => { "reminders_muted" => false } })
      suggestion.apply!
      expect(user.household_memberships.sole.reminders_muted).to be(false)

      suggestion.undo!
      expect(user.household_memberships.sole.reminders_muted).to be(true)
    end

    it "skips the overdue tasks that are still overdue, and puts them back" do
      overdue = 2.times.map do |n|
        create(:timeline_item, household:, user:, assignee: user, schedule: { "every" => 1, "unit" => "weeks" },
          next_due_at: now - (n + 1).days)
      end
      suggestion = offer("catch_up", evidence: { "tasks" => 2 },
        change: { "skip" => overdue.map { |task| { "id" => task.id, "next_due_at" => task.next_due_at.utc.iso8601 } } })
      overdue.last.complete!(by: user)
      suggestion.apply!

      expect(overdue.first.reload.next_due_at).to eq(now - 1.day + 1.week)
      expect(suggestion.reload.change["skipped"].size).to eq(1)
      expect(suggestion.text.applied).to eq("Skipped 1 task")

      suggestion.undo!
      expect(overdue.first.reload.next_due_at).to eq(now - 1.day)
    end

    it "marks turning on push as applied once the device has turned it on, but leaves undoing it to the device" do
      suggestion = offer("turn_on_reminders", evidence: { "late_tasks" => 2 }, change: { "push" => true })
      # As the app does: subscribe this device first, then apply
      user.push_subscriptions.create!(endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "key", auth: "auth")
      suggestion.apply!

      expect(suggestion.reload.status).to eq("applied")
      expect { suggestion.undo! }.to raise_error(Suggestion::NotPending)
    end

    it "won't mark turning on push as applied before the device has turned it on" do
      suggestion = offer("turn_on_reminders", evidence: { "late_tasks" => 2 }, change: { "push" => true })

      expect { suggestion.apply! }.to raise_error(Suggestions::Change::NotApplicable)
      expect(suggestion.reload.status).to eq("expired")
    end

    it "takes the suggestion back when it's refused as out of date" do
      suggestion = repeat_less_often
      item.update!(schedule: { "every" => 3, "unit" => "weeks" })

      expect { suggestion.apply! }.to raise_error(Suggestions::Change::NotApplicable)
      expect(suggestion.reload.status).to eq("expired")
    end

    it "refuses a skip that's become impossible, rather than failing" do
      task = create(:timeline_item, household:, user:, assignee: user, schedule: { "every" => 1, "unit" => "weeks" },
        next_due_at: now - 1.day)
      suggestion = offer("catch_up", evidence: { "tasks" => 1 },
        change: { "skip" => [ { "id" => task.id, "next_due_at" => task.next_due_at.utc.iso8601 } ] })
      allow_any_instance_of(TimelineItem).to receive(:skip!).and_raise(TimelineItem::CannotSkip, "It has no due date to skip")

      expect { suggestion.apply! }.to raise_error(Suggestions::Change::NotApplicable, "It has no due date to skip")
      expect(suggestion.reload.status).to eq("expired")
    end

    it "can't be undone once a setting it changed has been changed again" do
      suggestion = offer("reminder_hour", evidence: { "usual_hour" => 18 }, change: { "user" => { "notification_hour" => 17 } })
      suggestion.apply!
      user.reload.update!(notification_hour: 19)

      expect { suggestion.reload.undo! }.to raise_error(Suggestions::Change::NotApplicable, "It's been changed again since")
      expect(user.reload.notification_hour).to eq(19)
    end

    it "can't be undone once a household's reminders have been muted or unmuted again" do
      user.household_memberships.update_all(reminders_muted: true)
      suggestion = offer("unmute_household", evidence: { "late_tasks" => 2 }, change: { "membership" => { "reminders_muted" => false } })
      suggestion.apply!
      user.household_memberships.update_all(reminders_muted: true)

      expect { suggestion.reload.undo! }.to raise_error(Suggestions::Change::NotApplicable)
    end

    it "checks it's still pending against the saved row, not a stale copy" do
      suggestion = repeat_less_often
      stale = described_class.find(suggestion.id)
      suggestion.apply!

      expect { stale.apply! }.to raise_error(Suggestion::NotPending)
      expect(item.reload.schedule.every).to eq(2)
    end
  end

  describe "#dismiss!" do
    it "turns it down for now, or for good, and clears its note from the bell" do
      suggestion = repeat_less_often
      Notification.suggestion!(suggestion)
      suggestion.dismiss!(forever: true)

      expect(suggestion.reload.status).to eq("declined")
      expect(user.notifications).to be_empty
    end
  end

  describe "#shown!" do
    it "notes the first time it's on screen, and only the first" do
      suggestion = repeat_less_often
      suggestion.shown!
      suggestion.shown!(now: now + 1.day)

      expect(suggestion.reload.shown_at).to eq(now)
    end
  end

  describe ".next_for" do
    it "shows the best one that still applies, taking back the rest" do
      stale = repeat_less_often(score: 0.9)
      item.update!(schedule: { "every" => 3, "unit" => "weeks" })
      best = offer("reminder_hour", evidence: { "usual_hour" => 18 }, change: { "user" => { "notification_hour" => 17 } })

      expect(described_class.next_for(user)).to eq(best)
      expect(stale.reload.status).to eq("expired")
      # Fetching it isn't seeing it: the app marks it shown (#shown!)
      expect(best.reload.shown_at).to be_nil
    end

    it "passes over one it fails to take back, and reports it" do
      stale = repeat_less_often(score: 0.9)
      item.update!(schedule: { "every" => 3, "unit" => "weeks" })
      best = offer("reminder_hour", evidence: { "usual_hour" => 18 }, change: { "user" => { "notification_hour" => 17 } })
      allow_any_instance_of(described_class).to receive(:expire!).and_raise("boom")
      allow(Sentry).to receive(:capture_exception)

      expect(described_class.next_for(user)).to eq(best)
      expect(Sentry).to have_received(:capture_exception).with(an_instance_of(RuntimeError), extra: { suggestion_id: stale.id })
    end

    it "lets them go unanswered for two weeks at most" do
      repeat_less_often
      travel Suggestions::PENDING_FOR + 1.minute

      expect(described_class.next_for(user)).to be_nil
    end
  end

  describe "turning suggestions off" do
    it "takes back any that are waiting" do
      suggestion = repeat_less_often
      user.update!(suggestions_enabled: false)

      expect(suggestion.reload.status).to eq("expired")
    end
  end

  describe "leaving the household" do
    it "drops their suggestions about it" do
      repeat_less_often
      household.update!(owner: housemate)
      household.users.delete(user)

      expect(user.suggestions).to be_empty
    end

    it "clears their notes about it from the bell" do
      Notification.suggestion!(repeat_less_often)
      household.update!(owner: housemate)
      household.users.delete(user)

      expect(user.notifications.where(kind: "suggestion")).to be_empty
    end
  end
end
