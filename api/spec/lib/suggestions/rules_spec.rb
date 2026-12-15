require 'rails_helper'
require_relative '../../support/task_history'

# Each pattern, from a history that shows it and one that doesn't. Every suggestion found is also
# saved and worded (Suggestions::Text), so each kind's wording is checked too.
RSpec.describe "Suggestion rules" do
  include TaskHistory

  # A Monday
  let(:now) { Time.utc(2026, 6, 1, 12) }
  let(:household) { create(:household, name: "Flat") }
  let(:user) { create(:user, name: "Robin Lee", household:, households: [ household ], created_at: now - 10.weeks, time_zone: "UTC") }
  let(:housemate) { create(:user, name: "Alex Kim", household:, households: [ household ], created_at: now - 10.weeks) }

  around { |example| travel_to(now) { example.run } }

  # Weekly, a week after it's done, or on `weekdays`
  def task(title: "Bins", assignee: user, weekdays: nil, **attributes)
    schedule = { "every" => 1, "unit" => "weeks" }.merge(weekdays ? { "weekdays" => weekdays } : {})
    create(:timeline_item, household:, user:, title:, assignee:, time_zone: "UTC", created_at: now - 9.weeks,
      last_completed_at: now - 3.days, next_due_at: now + 4.days, **{ schedule: }.merge(attributes))
  end

  def found(rule) = rule.call(Suggestions::Context.new(user, now:))

  # Saved and worded, as it would be offered
  def offered(candidate)
    Suggestions::Generator.offer!(Suggestions::Context.new(user, now:), candidate)
  end

  describe Suggestions::ScheduleRules::RepeatLessOften do
    let(:item) { task }

    it "suggests repeating as often as it's really done when it's put off at least half the time" do
      [ 7, 4, 1 ].each { |weeks| done(item, at: now - weeks.weeks) }
      [ 6, 5, 3 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 3, "unit" => "weeks" } })
      expect(offered(candidate).title).to eq("Repeat “Bins” every 3 weeks?")
      expect(offered(candidate)).to be_nil # already pending
    end

    it "leaves a task that's mostly done alone" do
      [ 7, 6, 5, 4 ].each { |weeks| done(item, at: now - weeks.weeks) }
      snoozed(item, at: now - 2.weeks)

      expect(found(described_class)).to be_empty
    end

    it "leaves it to the due time when it's snoozed to the next day each time" do
      item.update!(due_time: "09:00")
      done(item, at: now - 6.weeks)
      [ 3, 2, 1 ].each { |weeks| snoozed(item, at: now - weeks.weeks, due: now - weeks.weeks, to: now - weeks.weeks + 1.day) }

      expect(found(described_class)).to be_empty
      expect(found(Suggestions::ScheduleRules::RemoveDueTime).sole.change).to eq("task" => { "due_time" => nil })
    end
  end

  describe Suggestions::ScheduleRules::MatchHowOftenDone do
    it "suggests repeating as often as it's done when it's always well late" do
      item = task
      [ 42, 28, 14, 1 ].each { |days| done(item, at: now - days.days, due: now - (days + 7).days) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 2, "unit" => "weeks" } })
      expect(offered(candidate).detail).to eq("It usually gets done about every 14 days, and it's been late 4 of the last 4 times.")
    end
  end

  describe Suggestions::ScheduleRules::RepeatMoreOften do
    it "suggests repeating more often when it's always done well early" do
      item = task(schedule: { "every" => 10, "unit" => "days" })
      [ 24, 18, 12, 6 ].each { |days| done(item, at: now - days.days, due: now - (days - 4).days) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 6, "unit" => "days" } })
      expect(offered(candidate).action).to eq("Repeat every 6 days")
    end
  end

  describe Suggestions::ScheduleRules::StopRepeating do
    it "asks whether a task that's only ever put off still needs repeating" do
      item = task
      [ 6, 4 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }
      [ 3, 1 ].each { |weeks| skipped(item, at: now - weeks.weeks) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => nil })
      expect(offered(candidate).title).to eq("Stop repeating “Bins”?")
    end

    it "waits until a new task has had time to settle" do
      item = task(created_at: now - 2.weeks)
      4.times { |n| snoozed(item, at: now - n.days) }

      expect(found(described_class)).to be_empty
    end
  end

  describe Suggestions::ScheduleRules::MoveToDay do
    it "suggests the day it's usually done" do
      item = task(weekdays: [ 1 ])
      # Saturdays
      [ 2, 9, 16, 23 ].each { |days| done(item, at: now - days.days) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 1, "unit" => "weeks", "weekdays" => [ 6 ] } })
      expect(offered(candidate).title).to eq("Move “Bins” to Saturdays?")
    end
  end

  describe Suggestions::ScheduleRules::DropDays do
    it "suggests dropping days it's never done on" do
      item = task(weekdays: [ 1, 4 ])
      # Mondays done, Thursdays skipped
      [ 7, 14, 21 ].each { |days| done(item, at: now - days.days, due: now - days.days) }
      [ 4, 11, 18 ].each { |days| skipped(item, at: now - days.days, due: now - days.days) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 1, "unit" => "weeks", "weekdays" => [ 1 ] } })
      expect(offered(candidate).title).to eq("Stop doing “Bins” on Thursdays?")
    end
  end

  describe Suggestions::ScheduleRules::MoveDueTime do
    it "suggests a due time that covers when it's usually done" do
      item = task(due_time: "18:00")
      [ 28, 21, 14, 7 ].each do |days|
        due = (now - days.days).change(hour: 18)
        done(item, at: due + 150.minutes, due:)
      end

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "due_time" => "21:00" })
      expect(offered(candidate).title).to eq("Make “Bins” due by 9pm?")
    end
  end

  describe Suggestions::ScheduleRules::UndateOneOff do
    it "offers to take the date off a one-off that's long overdue" do
      task(schedule: nil, next_due_at: now - 20.days)

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "next_due_at" => nil })
      expect(offered(candidate).detail).to start_with("It's been overdue for 20 days.")
    end
  end

  describe Suggestions::ReminderRules::TurnOnReminders do
    before do
      allow(WebPushConfig).to receive(:enabled?).and_return(true)
      task(title: "Bins", next_due_at: now - 3.days)
      task(title: "Plants", next_due_at: now - 2.days)
    end

    it "suggests push notifications when tasks go overdue without them" do
      candidate = found(described_class).sole
      expect(candidate.change).to eq("push" => true)
      expect(offered(candidate).detail).to start_with("2 tasks of yours went overdue recently.")
    end

    it "doesn't once a device has them" do
      user.push_subscriptions.create!(endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "key", auth: "auth")

      expect(found(described_class)).to be_empty
    end
  end

  describe Suggestions::ReminderRules::UnmuteHousehold do
    it "suggests unmuting a household whose tasks go overdue" do
      user.household_memberships.where(household:).update_all(reminders_muted: true)
      task(title: "Bins", next_due_at: now - 3.days)
      task(title: "Plants", next_due_at: now - 2.days)

      candidate = found(described_class).sole
      expect(candidate.change).to eq("membership" => { "reminders_muted" => false })
      expect(offered(candidate).title).to eq("Turn reminders back on for Flat?")
    end
  end

  describe Suggestions::ReminderRules::OverdueNoticesOn do
    it "suggests turning back on the overdue notices that are off when tasks go far overdue" do
      user.update!(notify_overdue_5_days: false)
      task(title: "Bins", next_due_at: now - 6.days)
      task(title: "Plants", next_due_at: now - 8.days)

      candidate = found(described_class).sole
      expect(candidate.change).to eq("user" => { "notify_overdue_5_days" => true })
      expect(offered(candidate).action).to eq("Turn them on")
    end
  end

  describe Suggestions::ReminderRules::ReminderHour do
    it "suggests reminders an hour before things usually get done" do
      item = task
      6.times { |n| done(item, at: (now - (n + 1).days).change(hour: 18, min: 10 * n)) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("user" => { "notification_hour" => 17 })
      expect(offered(candidate).detail).to eq("You usually get things done around 6pm, but reminders come at 9am.")
    end

    it "leaves the hour alone when things get done at all times of day" do
      item = task
      [ 7, 10, 13, 16, 19, 22 ].each_with_index { |hour, n| done(item, at: (now - (n + 1).days).change(hour:)) }

      expect(found(described_class)).to be_empty
    end
  end

  describe Suggestions::SharingRules::HandOver do
    it "suggests handing a task over to the housemate who does it" do
      item = task
      [ 4, 3, 2, 1 ].each { |weeks| done(item, at: now - weeks.weeks, by: housemate) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "assignee_ids" => [ housemate.id ] })
      expect(offered(candidate).detail).to eq("Alex has done it 4 of the last 4 times.")
    end
  end

  describe Suggestions::SharingRules::ShareTurns do
    it "suggests taking turns at a housemate's task they keep doing" do
      item = task(assignee: housemate)
      [ 4, 3, 2 ].each { |weeks| done(item, at: now - weeks.weeks) }
      done(item, at: now - 1.week, by: housemate)

      candidate = found(described_class).sole
      expect(candidate.change).to eq("rotation" => { "user_ids" => [ housemate.id, user.id ], "start" => housemate.id })
      expect(offered(candidate).title).to eq("Take turns at “Bins” with Alex?")
    end
  end

  describe Suggestions::SharingRules::ClaimUnassigned do
    it "suggests taking on an unassigned task that keeps going wrong, to whoever usually does it" do
      housemate
      item = task(assignee: nil)
      [ 3, 1 ].each { |weeks| done(item, at: now - weeks.weeks, due: now - weeks.weeks - 2.days) }
      snoozed(item, at: now - 2.weeks)

      candidate = found(described_class).sole
      expect(candidate.change).to eq("task" => { "assignee_ids" => [ user.id ] })
      expect(offered(candidate).action).to eq("Assign to me")
    end
  end

  describe Suggestions::SharingRules::TakeTurnsInstead do
    it "suggests taking turns at a shared task that keeps going wrong" do
      item = task(assignee: nil, assignee_ids: [ user.id, housemate.id ])
      [ 4, 2 ].each { |weeks| snoozed(item, at: now - weeks.weeks) }
      [ 3, 1 ].each { |weeks| done(item, at: now - weeks.weeks, due: now - weeks.weeks - 3.days) }

      candidate = found(described_class).sole
      expect(candidate.change).to eq("rotation" => { "user_ids" => [ user.id, housemate.id ], "start" => user.id })
      expect(offered(candidate).detail).to start_with("It's shared between 2 people")
    end
  end

  describe Suggestions::LoadRules::SpreadOut do
    it "suggests moving the task put off most from a busy day to the quietest" do
      tasks = %w[Bins Plants Laundry Hoover].map { |title| task(title:, weekdays: [ 1 ]) }
      tasks.each { |item| done(item, at: now - 1.week) && snoozed(item, at: now - 2.weeks) }
      snoozed(tasks[2], at: now - 3.weeks)

      candidate = found(described_class).sole
      expect(candidate.item).to eq(tasks[2])
      expect(candidate.change).to eq("task" => { "schedule" => { "every" => 1, "unit" => "weeks", "weekdays" => [ 2 ] } })
      expect(offered(candidate).title).to eq("Move “Laundry” to Tuesdays?")
    end
  end

  describe Suggestions::LoadRules::CatchUp do
    it "offers to skip a pile of overdue tasks" do
      items = 5.times.map { |n| task(title: "Task #{n}", next_due_at: now - (n + 1).days) }

      candidate = found(described_class).sole
      expect(candidate.change["skip"].map { |entry| entry["id"] }).to match_array(items.map(&:id))
      expect(offered(candidate).title).to eq("Skip 5 tasks and start fresh?")
    end

    it "needs fewer for someone who's been away" do
      3.times { |n| task(title: "Task #{n}", next_due_at: now - (n + 1).days) }
      expect(found(described_class)).to be_empty

      user.update!(last_seen_at: now - 20.days)
      candidate = found(described_class).sole
      expect(candidate.evidence).to eq("tasks" => 3, "away_days" => 20)
      expect(offered(candidate).detail).to start_with("Welcome back. While you were away, 3 tasks went overdue.")
    end
  end

  describe Suggestions::Context do
    it "counts a task nobody's assigned as whoever looks after it most" do
      item = task(assignee: nil)
      [ 3, 2 ].each { |weeks| done(item, at: now - weeks.weeks, by: housemate) }
      done(item, at: now - 1.week)

      expect(Suggestions::Context.new(user, now:).mine?(item)).to be(false)
      expect(Suggestions::Context.new(housemate, now:).mine?(item)).to be(true)
    end

    it "leaves out a housemate's private tasks" do
      create(:timeline_item, household:, user: housemate, private: true)

      expect(Suggestions::Context.new(user, now:).items).to be_empty
    end
  end
end
