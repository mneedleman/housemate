require 'rails_helper'
require_relative '../../support/task_history'

RSpec.describe Suggestions::Generator do
  include TaskHistory

  let(:now) { Time.utc(2026, 6, 1, 12) }
  let(:household) { create(:household) }
  let(:user) { create(:user, household:, households: [ household ], created_at: now - 10.weeks) }

  around { |example| travel_to(now) { example.run } }

  # Put off every time it's due, but done now and then: worth repeating less often
  def struggling_task(title: "Bins")
    create(:timeline_item, household:, user:, title:, assignee: user, frequency_value: 1, frequency_unit: :weeks,
      last_completed_at: now - 3.days, next_due_at: now + 4.days).tap do |item|
      [ 7, 4, 1 ].each { |weeks| done(item, at: now - weeks.weeks) }
      [ 6, 5, 3 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }
    end
  end

  def overdue_tasks(count)
    count.times.map do |n|
      create(:timeline_item, household:, user:, title: "Task #{n}", assignee: user, frequency_value: 1,
        frequency_unit: :weeks, next_due_at: now - (n + 1).days)
    end
  end

  describe ".run!" do
    it "offers someone the best suggestion for them, and tells them in the bell without a push" do
      struggling_task

      expect(described_class.run!).to eq(expired: 0, offered: 1, held_back: 0, measured: 0)
      suggestion = user.suggestions.sole
      expect(suggestion.kind).to eq("repeat_less_often")
      expect(user.notifications.sole).to have_attributes(kind: "suggestion", message: suggestion.title)
      expect(user.notifications.sole.push?).to be(false)
    end

    it "keeps going when one person's suggestions fail, and reports it" do
      other = create(:user, household:, households: [ household ], created_at: now - 10.weeks)
      struggling_task
      create(:timeline_item, household:, user: other, title: "Plants", assignee: other, frequency_value: 1,
        frequency_unit: :weeks, last_completed_at: now - 3.days, next_due_at: now + 4.days).tap do |item|
        [ 7, 4, 1 ].each { |weeks| done(item, at: now - weeks.weeks, by: other) }
        [ 6, 5, 3 ].each { |weeks| snoozed(item, at: now - weeks.weeks, by: other) }
      end
      allow(Suggestions::Context).to receive(:new).and_call_original
      allow(Suggestions::Context).to receive(:new).with(have_attributes(id: user.id), any_args).and_raise("boom")
      allow(Sentry).to receive(:capture_exception)

      expect(described_class.run![:offered]).to eq(1)
      expect(other.suggestions.count).to eq(1)
      expect(Sentry).to have_received(:capture_exception).with(an_instance_of(RuntimeError), extra: { user_id: user.id })
    end

    it "offers at most one a week" do
      struggling_task
      described_class.run!
      struggling_task(title: "Plants")
      described_class.run!

      expect(user.suggestions.count).to eq(1)
      travel 1.week
      described_class.run!
      expect(user.suggestions.count).to eq(2)
    end

    it "leaves new users alone for their first weeks" do
      user.update!(created_at: now - 1.week)
      struggling_task

      expect(described_class.run![:offered]).to eq(0)
    end

    it "leaves alone anyone who's turned suggestions off" do
      user.update!(suggestions_enabled: false)
      struggling_task

      expect(described_class.run![:offered]).to eq(0)
    end

    it "doesn't offer a kind they've said never to" do
      struggling_task
      described_class.run!
      user.suggestions.sole.dismiss!(forever: true)
      struggling_task(title: "Plants")
      travel 1.week

      expect(described_class.run![:offered]).to eq(0)
    end

    it "doesn't offer the same thing about the same task again for a while after a no" do
      item = struggling_task
      described_class.run!
      user.suggestions.sole.dismiss!
      travel 1.week
      expect(described_class.run![:offered]).to eq(0)

      travel Suggestions::QUIET_FOR
      [ 3, 2, 1 ].each { |weeks| snoozed(item, at: Time.current - weeks.weeks) }
      done(item, at: Time.current - 1.day)
      expect(described_class.run![:offered]).to eq(1)
    end

    it "works them out but shows nobody in shadow mode" do
      allow(Suggestions).to receive(:mode).and_return("shadow")
      struggling_task
      described_class.run!

      expect(user.suggestions.count).to eq(1)
      expect(user.notifications).to be_empty
      expect(Suggestion.next_for(user)).to be_present
    end

    it "does nothing when turned off" do
      allow(Suggestions).to receive(:mode).and_return("off")
      struggling_task

      expect(described_class.run![:offered]).to eq(0)
      expect(Suggestion.count).to eq(0)
    end

    it "pushes a fresh start to someone who's been away with tasks piling up" do
      user.update!(last_seen_at: now - 20.days)
      overdue_tasks(3)
      described_class.run!

      expect(user.suggestions.sole.kind).to eq("catch_up")
      expect(user.notifications.sole.push?).to be(true)
    end

    it "takes back suggestions left unanswered too long" do
      struggling_task
      described_class.run!
      travel Suggestions::PENDING_FOR + 1.day

      expect(described_class.run![:expired]).to eq(1)
      expect(user.notifications).to be_empty
    end

    it "measures applied suggestions a month on" do
      item = struggling_task
      described_class.run!
      user.suggestions.sole.apply!
      travel Suggestions::OUTCOME_AFTER + 1.day
      item.reload.complete!(by: user, at: Time.current - 2.weeks)
      described_class.run!

      expect(user.suggestions.sole.outcome).to eq(
        "from" => now.iso8601,
        "before" => { "completions" => 2, "late" => 0, "snoozes" => 1, "skips" => 0, "due" => 2 },
        "after" => { "completions" => 1, "late" => 0, "snoozes" => 0, "skips" => 0, "due" => 1 },
        "still_using" => false
      )
    end

    it "records what the rules looked at" do
      struggling_task
      described_class.run!

      expect(user.suggestions.sole.features).to include(
        "mode" => "on", "days_using" => 70, "household_size" => 1, "my_tasks" => 1, "push" => false,
        "actions" => 6, "completions" => 3, "put_off_share" => 0.5, "median_gap_days" => 21.0, "rotating" => false
      )
    end

    context "holding some back for comparison" do
      before { allow(Suggestions).to receive(:hold_back?).and_return(true) }

      it "stores it, but neither shows nor tells anyone, and it's still their one for the week" do
        struggling_task

        expect(described_class.run!).to eq(expired: 0, offered: 0, held_back: 1, measured: 0)
        expect(user.suggestions.sole.status).to eq("held_back")
        expect(user.notifications).to be_empty
        expect(Suggestion.next_for(user)).to be_nil

        struggling_task(title: "Plants")
        expect(described_class.run![:held_back]).to eq(0)
      end

      it "doesn't offer the same thing about the same task while it's being measured" do
        struggling_task
        described_class.run!
        allow(Suggestions).to receive(:hold_back?).and_return(false)
        travel 1.week

        expect(described_class.run![:offered]).to eq(0)
      end

      it "measures it a month after it was made, and whether they're still using the app" do
        item = struggling_task
        described_class.run!
        travel Suggestions::OUTCOME_AFTER + 1.day
        user.update!(last_seen_at: Time.current)
        item.reload.complete!(by: user, at: Time.current - 2.weeks)

        expect { described_class.run! }.not_to(change { user.suggestions.sole.updated_at })
        expect(user.suggestions.sole.outcome).to include(
          "from" => now.iso8601, "after" => include("completions" => 1, "due" => 1), "still_using" => true
        )
      end

      it "holds back one offered on the spot too" do
        item = struggling_task
        3.times { |n| snoozed(item, at: now - n.hours) }

        expect(Suggestions::OnTheSpot.check!(item, user)).to have_attributes(status: "held_back")
      end
    end

    it "measures ones turned down from when they were made" do
      struggling_task
      described_class.run!
      user.suggestions.sole.dismiss!(now: now + 3.days)
      travel Suggestions::OUTCOME_AFTER + 1.day
      described_class.run!

      expect(user.suggestions.sole.outcome["from"]).to eq(now.iso8601)
    end
  end

  describe ".welcome_back!" do
    it "offers a fresh start on coming back, even with a suggestion already this week" do
      struggling_task
      described_class.run!
      overdue_tasks(3)

      expect(described_class.welcome_back!(user, last_seen_at: now - 15.days)).to have_attributes(
        kind: "catch_up", evidence: { "tasks" => 3, "away_days" => 15 }
      )
    end

    it "offers nothing when little piled up" do
      overdue_tasks(2)

      expect(described_class.welcome_back!(user, last_seen_at: now - 15.days)).to be_nil
    end
  end
end
