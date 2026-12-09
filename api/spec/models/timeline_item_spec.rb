# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  assignee_ids      :integer          default([]), not null, is an Array
#  body              :text
#  deleted_at        :datetime
#  due_time          :string
#  frequency_unit    :integer          default("days")
#  frequency_value   :integer
#  last_completed_at :datetime
#  next_due_at       :datetime
#  private           :boolean          default(FALSE), not null
#  repeat_days       :integer          default([]), not null, is an Array
#  time_zone         :string
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  household_id      :bigint           not null
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_ids  (assignee_ids) USING gin
#  index_timeline_items_on_deleted_at    (deleted_at)
#  index_timeline_items_on_household_id  (household_id)
#  index_timeline_items_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
require 'rails_helper'

RSpec.describe TimelineItem, type: :model do
  let(:weekly) { { frequency_value: 1, frequency_unit: :weeks } }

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

    item.update!(frequency_value: 3, frequency_unit: :days)

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 13))
  end

  it "keeps the due date when only the last-done date changes" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    item.update!(last_completed_at: Time.utc(2026, 1, 12))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 17))
  end

  it "keeps a chosen due date when the frequency changes before it's ever done" do
    item = create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12))

    item.update!(frequency_value: 2)

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 12))
  end

  it "has nothing due after completion without a frequency" do
    item = create(:timeline_item, next_due_at: Time.utc(2026, 1, 12))

    item.complete!

    expect(item.next_due_at).to be_nil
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

  describe "repeating on chosen days" do
    let(:zone) { ActiveSupport::TimeZone["America/New_York"] }
    let(:weekdays) { { **weekly, repeat_days: [ 1, 2, 3, 4, 5 ], time_zone: "America/New_York" } }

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
      item = create(:timeline_item, **weekly, repeat_days: [ 1, 4 ], time_zone: "America/New_York",
        next_due_at: zone.local(2026, 1, 12))

      travel_to(zone.local(2026, 1, 13, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 15))
    end

    it "skips weeks when it repeats every few weeks" do
      item = create(:timeline_item, frequency_value: 2, frequency_unit: :weeks, repeat_days: [ 1, 3 ],
        time_zone: "America/New_York", next_due_at: zone.local(2026, 1, 14))

      travel_to(zone.local(2026, 1, 14, 10)) { item.complete! }
      expect(item.reload.next_due_at).to eq(zone.local(2026, 1, 26))
    end

    it "reschedules from the last completion when the days change" do
      item = create(:timeline_item, **weekly, time_zone: "America/New_York", last_completed_at: zone.local(2026, 1, 12, 9))

      item.update!(repeat_days: [ 3, 6 ])

      expect(item.next_due_at).to eq(zone.local(2026, 1, 14))
    end

    it "stops using them once it no longer repeats weekly" do
      item = create(:timeline_item, **weekdays)

      item.update!(frequency_value: 3, frequency_unit: :days)

      expect(item.repeat_days).to eq([])
    end

    it "only takes days of the week, for weekly tasks" do
      expect(build(:timeline_item, **weekly, repeat_days: [ 7 ])).not_to be_valid
      expect(build(:timeline_item, frequency_value: 1, frequency_unit: :months, repeat_days: [ 1 ])).not_to be_valid
      expect(build(:timeline_item, **weekly, repeat_days: [ 5, 1, 1 ]).tap(&:validate).repeat_days).to eq([ 1, 5 ])
    end
  end

  describe "#snooze!" do
    let(:now) { Time.utc(2026, 1, 14, 9) }
    let(:item) { create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 5), next_due_at: Time.utc(2026, 1, 12)) }

    it "moves only the due date" do
      item.snooze!(to: Time.utc(2026, 1, 16), now:)

      expect(item.reload).to have_attributes(next_due_at: Time.utc(2026, 1, 16), last_completed_at: Time.utc(2026, 1, 5), frequency_value: 1)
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
end
