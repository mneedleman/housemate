# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  assignee_ids      :integer          default([]), not null, is an Array
#  body              :text
#  checklist         :jsonb            not null
#  checklist_done    :integer          default([]), not null, is an Array
#  deleted_at        :datetime
#  due_time          :string
#  last_completed_at :datetime
#  next_due_at       :datetime
#  paused_at         :datetime
#  paused_until      :datetime
#  points            :integer
#  private           :boolean          default(FALSE), not null
#  schedule          :jsonb
#  time_zone         :string
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  household_id      :bigint           not null
#  request_id        :string
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_ids            (assignee_ids) USING gin
#  index_timeline_items_on_deleted_at              (deleted_at)
#  index_timeline_items_on_household_id            (household_id)
#  index_timeline_items_on_user_id                 (user_id)
#  index_timeline_items_on_user_id_and_request_id  (user_id,request_id) UNIQUE WHERE (request_id IS NOT NULL)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
require 'rails_helper'

RSpec.describe TimelineItem, type: :model do
  let(:weekly) { { schedule: { "every" => 1, "unit" => "weeks" } } }

  it "is not due until it's done once or given a due date" do
    expect(create(:timeline_item, **weekly).next_due_at).to be_nil
  end

  it "is first due one interval after it was last done" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 17))
  end

  it "keeps a first due date chosen at creation" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10), next_due_at: Time.utc(2026, 1, 12))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 12))
  end

  it "schedules the next due date when completed" do
    item = create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12))

    travel_to(Time.utc(2026, 1, 14, 9)) { item.complete! }

    expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 21, 9))
  end

  it "reschedules when the frequency changes" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    item.update!(schedule: { "every" => 3, "unit" => "days" })

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 13))
  end

  it "keeps the due date when only the last-done date changes" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    item.update!(last_completed_at: Time.utc(2026, 1, 12))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 17))
  end

  it "keeps a chosen due date when the frequency changes before it's ever done" do
    item = create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12))

    item.update!(schedule: { "every" => 2, "unit" => "weeks" })

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 12))
  end

  it "has nothing due after completion as a one-off" do
    item = create(:timeline_item, schedule: nil, next_due_at: Time.utc(2026, 1, 12))

    item.complete!

    expect(item.next_due_at).to be_nil
  end

  it "refuses a schedule that doesn't make sense, saying why" do
    item = build(:timeline_item, schedule: { "every" => 1, "unit" => "months", "weekdays" => [ 1 ] })

    expect(item).not_to be_valid
    expect(item.errors.full_messages).to include("Schedule can't have weekdays when it repeats in months")
  end

  it "says how it repeats" do
    expect(build(:timeline_item, **weekly).repeat_label).to eq("A week after it's done")
    expect(build(:timeline_item, schedule: nil).repeat_label).to eq("One-off")
  end

  # January 2026: the 12th is a Monday
  describe "with a due time" do
    let(:zone) { ActiveSupport::TimeZone["America/New_York"] }
    let(:item) do
      create(:timeline_item, **weekly, due_time: "18:30", time_zone: "America/New_York",
        next_due_at: zone.local(2026, 1, 12))
    end

    it "puts a chosen due date at that time, in its time zone" do
      expect(item.next_due_at).to eq(zone.local(2026, 1, 12, 18, 30))
    end

    it "keeps the time when completed, a day later or not" do
      travel_to(zone.local(2026, 1, 13, 9)) { item.complete! }

      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 20, 18, 30))
    end

    it "moves the due date to a new time, on the same day" do
      item.update!(due_time: "07:15")

      expect(item.next_due_at).to eq(zone.local(2026, 1, 12, 7, 15))
    end

    it "keeps the time when snoozed" do
      travel_to(zone.local(2026, 1, 12, 9)) { item.snooze!(to: zone.local(2026, 1, 14)) }

      expect(item.next_due_at).to eq(zone.local(2026, 1, 14, 18, 30))
    end

    it "is due one interval after it was last done, at that time" do
      done = create(:timeline_item, **weekly, due_time: "08:00", time_zone: "America/New_York",
        last_completed_at: zone.local(2026, 1, 10, 21))

      expect(done.next_due_at).to eq(zone.local(2026, 1, 17, 8))
    end

    it "only takes times of day" do
      expect(build(:timeline_item, due_time: "25:00")).not_to be_valid
      expect(build(:timeline_item, due_time: "6pm")).not_to be_valid
    end
  end

  describe "on set days" do
    let(:zone) { ActiveSupport::TimeZone["America/New_York"] }

    def on(unit, every: 1, **days) = { schedule: { "every" => every, "unit" => unit, **days.transform_keys(&:to_s) }, time_zone: "America/New_York" }

    let(:weekdays) { on("weeks", weekdays: [ 1, 2, 3, 4, 5 ]) }

    it "is first due on the next of them, today included" do
      saturday = travel_to(zone.local(2026, 1, 17, 10)) { create(:timeline_item, **weekdays) }
      tuesday = travel_to(zone.local(2026, 1, 13, 10)) { create(:timeline_item, **weekdays) }

      expect(saturday.next_due_at).to eq(zone.local(2026, 1, 19))
      expect(tuesday.next_due_at).to eq(zone.local(2026, 1, 13))
    end

    it "is due the next of them once completed" do
      item = create(:timeline_item, **weekdays, due_time: "08:00", next_due_at: zone.local(2026, 1, 13))

      travel_to(zone.local(2026, 1, 13, 7)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 14, 8))
    end

    it "skips to the next week after the last of them" do
      item = create(:timeline_item, **weekdays, next_due_at: zone.local(2026, 1, 16))

      travel_to(zone.local(2026, 1, 16, 20)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 19))
    end

    it "isn't due again for the same day when done ahead of time" do
      item = create(:timeline_item, **weekdays, next_due_at: zone.local(2026, 1, 19))

      # Done on the Saturday before
      travel_to(zone.local(2026, 1, 17, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 20))
    end

    it "is due on the next of them after an overdue completion" do
      item = create(:timeline_item, **on("weeks", weekdays: [ 1, 4 ]), next_due_at: zone.local(2026, 1, 12))

      travel_to(zone.local(2026, 1, 13, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 15))
    end

    it "skips weeks when it repeats every few weeks" do
      item = create(:timeline_item, **on("weeks", every: 2, weekdays: [ 1, 3 ]), next_due_at: zone.local(2026, 1, 14))

      travel_to(zone.local(2026, 1, 14, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 26))
    end

    it "is due on the next of them when they're chosen, today included, even if it's been done before" do
      item = create(:timeline_item, **weekly, time_zone: "America/New_York", last_completed_at: zone.local(2026, 1, 5, 9))

      # A Tuesday: the last completion would make it overdue from the 7th
      travel_to(zone.local(2026, 1, 20, 10)) { item.update!(schedule: { "every" => 1, "unit" => "weeks", "weekdays" => [ 3, 6 ] }) }

      expect(item.next_due_at).to eq(zone.local(2026, 1, 21))
    end

    it "keeps its due date when the schedule isn't changed" do
      item = travel_to(zone.local(2026, 1, 13, 10)) { create(:timeline_item, **weekdays) }

      item.update!(title: "Walk the dog", **weekdays)

      expect(item.next_due_at).to eq(zone.local(2026, 1, 13))
    end

    it "monthly on days of the month, uses the last day of shorter months" do
      item = travel_to(zone.local(2027, 1, 20, 10)) { create(:timeline_item, **on("months", days: [ 31 ]), due_time: "09:00") }
      expect(item.next_due_at).to eq(zone.local(2027, 1, 31, 9))

      travel_to(zone.local(2027, 1, 31, 12)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2027, 2, 28, 9))
    end

    it "monthly on the second Monday" do
      item = travel_to(zone.local(2026, 12, 15, 10)) { create(:timeline_item, **on("months", weekdays_of_month: [ { week: 2, weekday: 1 } ])) }
      expect(item.next_due_at).to eq(zone.local(2027, 1, 11))

      travel_to(zone.local(2027, 1, 12, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2027, 2, 8))
    end

    it "yearly on dates, skipping to the next one when one is skipped" do
      item = travel_to(zone.local(2026, 12, 15, 10)) { create(:timeline_item, **on("years", dates: [ "04-10", "12-10" ])) }
      expect(item.next_due_at).to eq(zone.local(2027, 4, 10))

      travel_to(zone.local(2027, 4, 11, 10)) { item.skip! }
      expect(item.reload.next_due_at).to eq(zone.local(2027, 12, 10))
    end
  end

  describe "#snooze!" do
    let(:now) { Time.utc(2026, 1, 14, 9) }
    let(:item) { create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 5), next_due_at: Time.utc(2026, 1, 12)) }

    it "moves only the due date" do
      item.snooze!(to: Time.utc(2026, 1, 16), now:)

      expect(item.reload).to have_attributes(next_due_at: Time.utc(2026, 1, 16), last_completed_at: Time.utc(2026, 1, 5), schedule: Schedule.new(every: 1, unit: "weeks"))
    end

    it "still schedules the next due date from when it's done" do
      item.snooze!(to: Time.utc(2026, 1, 16), now:)
      travel_to(Time.utc(2026, 1, 15, 9)) { item.complete! }

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 22, 9))
    end

    it "refuses a date that isn't in the future" do
      expect { item.snooze!(to: now - 1.hour, now:) }.to raise_error(TimelineItem::CannotSnooze)
    end

    it "refuses to bring a task forward" do
      item.update!(next_due_at: Time.utc(2026, 1, 20))

      expect { item.snooze!(to: Time.utc(2026, 1, 18), now:) }.to raise_error(TimelineItem::CannotSnooze)
      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 20))
    end

    it "refuses more than a year ahead" do
      expect { item.snooze!(to: now + 1.year + 1.day, now:) }.to raise_error(TimelineItem::CannotSnooze)
    end

    it "refuses a task with no due date" do
      item.update!(next_due_at: nil)

      expect { item.snooze!(to: now + 1.day, now:) }.to raise_error(TimelineItem::CannotSnooze)
    end
  end

  describe "#undo_snooze!" do
    let(:item) { create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 16)) }

    it "puts back the due date it had" do
      item.undo_snooze!(snoozed_until: Time.utc(2026, 1, 16), next_due_at: Time.utc(2026, 1, 12))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 12))
    end

    it "is refused once the due date has changed since" do
      item.complete!(at: Time.utc(2026, 1, 15))

      expect { item.undo_snooze!(snoozed_until: Time.utc(2026, 1, 16), next_due_at: Time.utc(2026, 1, 12)) }
        .to raise_error(TimelineItem::ChangedSince)
      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 22))
    end
  end

  describe "#skip!" do
    let(:now) { Time.utc(2026, 1, 10, 9) }
    let(:item) { create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 5), next_due_at: Time.utc(2026, 1, 12)) }

    it "moves it on one interval without marking it done, and records the skip" do
      item.skip!(now:)

      expect(item.reload).to have_attributes(next_due_at: Time.utc(2026, 1, 19), last_completed_at: Time.utc(2026, 1, 5))
      expect(item.timeline_item_instances.sole).to have_attributes(scheduled_for: Time.utc(2026, 1, 12), skipped_at: now, completed_at: nil)
    end

    it "moves an overdue task on until it's due in the future" do
      item.skip!(now: Time.utc(2026, 1, 27))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 2, 2))
      expect(item.timeline_item_instances.sole.scheduled_for).to eq(Time.utc(2026, 1, 12))
    end

    it "moves on to the next chosen day, keeping its due time" do
      zone = ActiveSupport::TimeZone["America/New_York"]
      days = create(:timeline_item, schedule: { "every" => 1, "unit" => "weeks", "weekdays" => [ 1, 4 ] }, due_time: "08:00",
        time_zone: "America/New_York", next_due_at: zone.local(2026, 1, 12))

      days.skip!(now: zone.local(2026, 1, 11))
      expect(days.reload.next_due_at).to eq(zone.local(2026, 1, 15, 8))
    end

    it "leaves whoever's turn it is with it" do
      household = create(:household)
      ann, ben = create_list(:user, 2)
      household.users << ann << ben
      task = create(:timeline_item, household:, user: ann, **weekly, next_due_at: Time.utc(2026, 1, 12))
        .rotate_between!([ ann.id, ben.id ])

      task.skip!(now:)
      expect(task.reload.assignee).to eq(ann)
    end

    it "refuses a task with no due date, or a one-off" do
      expect { create(:timeline_item, **weekly, next_due_at: nil).skip!(now:) }.to raise_error(TimelineItem::CannotSkip)
      expect { create(:timeline_item, schedule: nil, next_due_at: now).skip!(now:) }.to raise_error(TimelineItem::CannotSkip)
    end
  end

  describe "#undo_skip!" do
    let(:item) { create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12)) }

    before { item.skip!(now: Time.utc(2026, 1, 10)) }

    it "puts back the due date it had and forgets the skip" do
      item.undo_skip!(skipped_until: Time.utc(2026, 1, 19), next_due_at: Time.utc(2026, 1, 12))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 12))
      expect(item.timeline_item_instances).to be_empty
    end

    it "is refused once the due date has changed since" do
      item.complete!(at: Time.utc(2026, 1, 15))

      expect { item.undo_skip!(skipped_until: Time.utc(2026, 1, 19), next_due_at: Time.utc(2026, 1, 12)) }
        .to raise_error(TimelineItem::ChangedSince)
      expect(item.timeline_item_instances.skips.count).to eq(1)
    end
  end

  describe "a one-off (doesn't repeat)" do
    let(:household) { create(:household) }
    let(:ann) { create(:user) }
    let(:ben) { create(:user) }
    let(:item) do
      create(:timeline_item, household:, user: ann, schedule: nil, next_due_at: Time.utc(2026, 1, 20))
    end

    before { household.users << ann << ben }

    it "has no schedule or interval" do
      expect(item.reload.schedule).to be_nil
      expect(item.interval).to be_nil
      expect(item).to be_one_off
    end

    it "is done once completed: no due date left, and off the open list" do
      travel_to(Time.utc(2026, 1, 18)) { item.complete! }

      expect(item.reload).to have_attributes(last_completed_at: Time.utc(2026, 1, 18), next_due_at: nil)
      expect(item).to be_done
      expect(described_class.open).not_to include(item)
    end

    it "is back on the open list once the completion is undone" do
      completed_at = travel_to(Time.utc(2026, 1, 18)) { item.complete! && item.last_completed_at }
      item.undo_complete!(completed_at:, last_completed_at: nil, next_due_at: Time.utc(2026, 1, 20))

      expect(item.reload).not_to be_done
      expect(described_class.open).to include(item)
    end

    it "is open until it's done, with or without a due date" do
      undated = create(:timeline_item, household:, user: ann, schedule: nil)

      expect(described_class.open).to include(item, undated)
    end

    it "leaves repeating tasks open, done or not, with or without a due date" do
      done_weekly = create(:timeline_item, household:, user: ann, **weekly, last_completed_at: Time.utc(2026, 1, 1))
      not_started = create(:timeline_item, household:, user: ann, **weekly)

      expect(described_class.open).to include(done_weekly, not_started)
    end

    it "keeps its due date when a repeating task is made one-off, even one done before" do
      task = create(:timeline_item, household:, user: ann, **weekly, last_completed_at: Time.utc(2026, 1, 1))
      expect(task.next_due_at).to eq(Time.utc(2026, 1, 8))

      task.update!(schedule: nil)

      expect(task.reload).to have_attributes(next_due_at: Time.utc(2026, 1, 8), schedule: nil)
      expect(task).not_to be_done
    end

    it "is scheduled from its last completion when made to repeat again" do
      travel_to(Time.utc(2026, 1, 18)) { item.complete! }

      item.update!(**weekly)

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 25))
      expect(described_class.open).to include(item)
    end

    it "can't take turns" do
      expect { item.rotate_between!([ ann.id, ben.id ]) }.to raise_error(ActiveRecord::RecordInvalid, /can't take turns/)
    end

    it "stops taking turns when made one-off, left with whoever's turn it was" do
      task = create(:timeline_item, household:, user: ann, **weekly).rotate_between!([ ann.id, ben.id ], start: ben.id)

      task.update!(schedule: nil)

      expect(task.reload.rotation).to be_nil
      expect(task.assignee).to eq(ben)
    end

    it "gets no heads-up before it's due" do
      expect(item.reminder_lead_days).to be_nil
    end
  end
end
