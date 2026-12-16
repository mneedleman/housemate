require 'rails_helper'

# == Schema Information
#
# Table name: pauses
#
#  id            :bigint           not null, primary key
#  ends_on       :date             not null
#  starts_on     :date             not null
#  created_at    :datetime         not null
#  updated_at    :datetime         not null
#  created_by_id :bigint
#  household_id  :bigint
#  user_id       :bigint
#
# Indexes
#
#  index_pauses_on_created_by_id  (created_by_id)
#  index_pauses_on_ends_on        (ends_on)
#  index_pauses_on_household_id   (household_id)
#  index_pauses_on_user_id        (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (created_by_id => users.id) ON DELETE => nullify
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
RSpec.describe Pause, type: :model do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann", time_zone: "UTC") }
  let(:ben) { create(:user, name: "Ben", time_zone: "UTC") }
  let(:cat) { create(:user, name: "Cat", time_zone: "UTC") }
  # Monday, Dec 14, 2026
  let(:now) { Time.utc(2026, 12, 14, 9) }

  before { household.users << ann << ben << cat }

  around { |example| travel_to(now) { example.run } }

  def task(due:, schedule: { "every" => 1, "unit" => "weeks" }, **attributes)
    create(:timeline_item, household:, user: ann, schedule:, next_due_at: due, time_zone: "UTC", **attributes)
  end

  def household_pause(from, to) = Pause.create!(household:, starts_on: from, ends_on: to, created_by: ann)
  def away(user, from, to) = Pause.create!(user:, starts_on: from, ends_on: to, created_by: user)

  describe "validations" do
    it "needs a household or a person, not both" do
      expect(Pause.new(starts_on: now.to_date, ends_on: now.to_date)).not_to be_valid
      expect(Pause.new(household:, user: ann, starts_on: now.to_date, ends_on: now.to_date)).not_to be_valid
    end

    it "ends on or after it starts, and lasts #{Pause::MAX_DAYS} days at most" do
      expect(Pause.new(user: ann, starts_on: Date.new(2026, 12, 20), ends_on: Date.new(2026, 12, 19))).not_to be_valid
      expect(Pause.new(user: ann, starts_on: Date.new(2026, 12, 20), ends_on: Date.new(2026, 12, 20) + Pause::MAX_DAYS)).not_to be_valid
      expect(Pause.new(user: ann, starts_on: Date.new(2026, 12, 20), ends_on: Date.new(2026, 12, 20) + Pause::MAX_DAYS - 1)).to be_valid
    end

    it "can't overlap another for the same person" do
      away(ann, Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      expect(Pause.new(user: ann, starts_on: Date.new(2026, 12, 28), ends_on: Date.new(2027, 1, 2))).not_to be_valid
      expect(Pause.new(user: ben, starts_on: Date.new(2026, 12, 28), ends_on: Date.new(2027, 1, 2))).to be_valid
    end
  end

  describe "moving due dates" do
    it "moves a weekly task's due dates in the pause to the first one after it" do
      item = task(due: Time.utc(2026, 12, 21))
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      expect(item.reload.next_due_at).to eq(Time.utc(2027, 1, 4))
      expect(item.paused_due_dates.sole).to have_attributes(due_at: Time.utc(2026, 12, 21), moved_to: Time.utc(2027, 1, 4))
    end

    it "moves a task on set days to the first set day on or after the day it ends" do
      item = task(due: Time.utc(2026, 12, 21), schedule: { "every" => 1, "unit" => "weeks", "weekdays" => [ 1, 3 ] })
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      # Back on Tuesday the 29th: the next Monday or Wednesday is Wednesday the 30th
      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 30))
    end

    it "moves a one-off to the day it ends, at its due time" do
      item = task(due: Time.utc(2026, 12, 22, 18), schedule: nil, due_time: "18:00")
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 29, 18))
    end

    it "leaves tasks due before or after it, and in other households, alone" do
      before_it = task(due: Time.utc(2026, 12, 18))
      after_it = task(due: Time.utc(2026, 12, 30))
      elsewhere = create(:timeline_item, household: create(:household), next_due_at: Time.utc(2026, 12, 22))
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      expect(before_it.reload.next_due_at).to eq(Time.utc(2026, 12, 18))
      expect(after_it.reload.next_due_at).to eq(Time.utc(2026, 12, 30))
      expect(elsewhere.reload.next_due_at).to eq(Time.utc(2026, 12, 22))
    end

    it "keeps due dates it gives later out of the pause, as when it's done just before" do
      item = task(due: Time.utc(2026, 12, 15))
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      item.complete!(at: Time.utc(2026, 12, 15, 9))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 29, 9))
    end

    it "lets a snooze into the pause stand: that date was chosen" do
      item = task(due: Time.utc(2026, 12, 15))
      household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      item.snooze!(to: Time.utc(2026, 12, 22))

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 22))
    end
  end

  describe "a person's pause" do
    it "covers their private tasks and the ones assigned only to them" do
      mine = task(due: Time.utc(2026, 12, 22), assignee_ids: [ ben.id ])
      private_one = create(:timeline_item, household:, user: ben, private: true, next_due_at: Time.utc(2026, 12, 22))
      shared = task(due: Time.utc(2026, 12, 22), assignee_ids: [ ben.id, cat.id ])
      unassigned = task(due: Time.utc(2026, 12, 22))
      away(ben, Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      expect(mine.reload.next_due_at).to eq(Time.utc(2026, 12, 29))
      expect(private_one.reload.next_due_at).to eq(Time.utc(2026, 12, 29))
      expect(shared.reload.next_due_at).to eq(Time.utc(2026, 12, 22))
      expect(unassigned.reload.next_due_at).to eq(Time.utc(2026, 12, 22))
    end

    it "covers a task assigned to them later" do
      away(ben, Date.new(2026, 12, 20), Date.new(2026, 12, 28))
      item = task(due: Time.utc(2026, 12, 22))

      item.update!(assignee_ids: [ ben.id ])

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 29))
    end

    it "passes their turn on a rotating task to the next person, telling them" do
      item = task(due: Time.utc(2026, 12, 22))
      item.rotate_between!([ ann.id, ben.id, cat.id ], start: ben.id)

      expect { away(ben, Date.new(2026, 12, 20), Date.new(2026, 12, 28)) }
        .to change { Notification.where(user: cat, kind: "turn_passed").count }.by(1)

      expect(item.reload.assignee).to eq(cat)
      # It isn't moved: it's still due, for Cat
      expect(item.next_due_at).to eq(Time.utc(2026, 12, 22))
      expect(item.rotation.completion_count).to eq(0)
    end

    it "skips them when a rotation comes round to them while they're away" do
      item = task(due: Time.utc(2026, 12, 15))
      item.rotate_between!([ ann.id, ben.id, cat.id ], start: ann.id)
      away(ben, Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      item.complete!(at: Time.utc(2026, 12, 15, 9))

      # Next due on the 22nd, while Ben's away: Cat's turn; Ben is next after her
      expect(item.reload.assignee).to eq(cat)
      expect(item.rotation.next_user_id).to eq(ann.id)
    end
  end

  describe "changing or ending it" do
    it "ended early, tasks carry on from that day: due dates it passed over don't come back" do
      passed = task(due: Time.utc(2026, 12, 21), schedule: { "every" => 1, "unit" => "weeks", "weekdays" => [ 1 ] })
      later = task(due: Time.utc(2026, 12, 26), schedule: nil)
      pause = household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      travel 10.days
      pause.update!(ends_on: Date.new(2026, 12, 23))

      # The 21st was passed over; the next Monday is the 28th
      expect(passed.reload.next_due_at).to eq(Time.utc(2026, 12, 28))
      # The 26th is after the new end, so it's back on its own date
      expect(later.reload.next_due_at).to eq(Time.utc(2026, 12, 26))
    end

    it "extended, moves due dates on again" do
      item = task(due: Time.utc(2026, 12, 21))
      pause = household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      pause.update!(ends_on: Date.new(2027, 1, 6))

      expect(item.reload.next_due_at).to eq(Time.utc(2027, 1, 11))
      expect(item.paused_due_dates.sole.due_at).to eq(Time.utc(2026, 12, 21))
    end

    it "cancelled, puts due dates back" do
      item = task(due: Time.utc(2026, 12, 21))
      pause = household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))

      pause.destroy!

      expect(item.reload.next_due_at).to eq(Time.utc(2026, 12, 21))
      expect(item.paused_due_dates).to be_empty
    end

    it "doesn't put back a due date that's changed since" do
      item = task(due: Time.utc(2026, 12, 21))
      pause = household_pause(Date.new(2026, 12, 20), Date.new(2026, 12, 28))
      item.update!(next_due_at: Time.utc(2027, 2, 1))

      pause.destroy!

      expect(item.reload.next_due_at).to eq(Time.utc(2027, 2, 1))
    end
  end

  describe "#pause_today (on the task)" do
    it "is the pause covering it today" do
      item = task(due: Time.utc(2026, 12, 10))
      pause = household_pause(Date.new(2026, 12, 13), Date.new(2026, 12, 20))

      expect(item.pause_today).to eq(pause)
      expect(task(due: Time.utc(2026, 12, 10), assignee_ids: [ ben.id ]).pause_today).to eq(pause)
    end
  end

  describe "reminders" do
    it "aren't sent about paused tasks, or to anyone away" do
      task(due: Time.utc(2026, 12, 13), assignee_ids: [ ann.id ])
      task(due: Time.utc(2026, 12, 13), assignee_ids: [ ben.id, cat.id ])
      away(ann, Date.new(2026, 12, 14), Date.new(2026, 12, 20))
      away(ben, Date.new(2026, 12, 14), Date.new(2026, 12, 20))
      hour = Time.utc(2026, 12, 14, 23)

      expect(TaskReminder.send_due_to!(ann, now: hour)).to eq(0)
      expect(TaskReminder.send_due_to!(ben, now: hour)).to eq(0)
      # The shared task is still active for Cat
      expect(TaskReminder.send_due_to!(cat, now: hour)).to eq(1)
    end
  end

  describe ".send_ending_notices!" do
    it "tells each person the day before they're back, once, with what's due that week" do
      pause = household_pause(Date.new(2026, 12, 14), Date.new(2026, 12, 20))
      task(due: Time.utc(2026, 12, 23))
      task(due: Time.utc(2027, 1, 5))

      expect(Pause.send_ending_notices!(now: Time.utc(2026, 12, 19, 23))).to eq(0)
      expect(Pause.send_ending_notices!(now: Time.utc(2026, 12, 20, 23))).to eq(3)
      expect(Pause.send_ending_notices!(now: Time.utc(2026, 12, 20, 23, 30))).to eq(0)

      notice = Notification.find_by(user: ann, kind: "pause_ending")
      expect(notice.params).to include("pause_id" => pause.id, "due_this_week" => 1)
      expect(notice.message).to include("back tomorrow").and include("1 task due")
    end
  end

  describe ".covered_absence?" do
    it "is true when a pause of theirs overlapped the time they were away" do
      away(ann, Date.new(2026, 12, 1), Date.new(2026, 12, 10))

      expect(Pause.covered_absence?(ann, from: Time.utc(2026, 11, 28), to: now)).to be(true)
      expect(Pause.covered_absence?(ben, from: Time.utc(2026, 11, 28), to: now)).to be(false)
    end
  end
end
