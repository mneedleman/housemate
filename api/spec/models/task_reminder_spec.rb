require 'rails_helper'

# == Schema Information
#
# Table name: task_reminders
#
#  id               :bigint           not null, primary key
#  due_at           :datetime         not null
#  stage            :string           not null
#  created_at       :datetime         not null
#  timeline_item_id :bigint           not null
#  user_id          :bigint           not null
#
# Indexes
#
#  index_task_reminders_on_timeline_item_id  (timeline_item_id)
#  index_task_reminders_once_per_due_date    (user_id,timeline_item_id,stage,due_at) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
RSpec.describe TaskReminder do
  let(:me) { create(:user, name: "Me", time_zone: "America/New_York", notification_hour: 9) }
  let(:housemate) { create(:user, name: "Housemate") }
  let(:home) { create(:household, name: "Home", owner: me) }

  before do
    home.users << me << housemate
    # 10am in New York: past my reminder hour
    travel_to Time.find_zone("America/New_York").local(2026, 12, 10, 10)
  end

  def due(days, unit: "days", value: 1, **attrs)
    date = Time.find_zone("America/New_York").local(2026, 12, 10) + days.days
    schedule = unit == "never" ? nil : { "every" => value, "unit" => unit }
    create(:timeline_item, household: home, user: me, title: "Task", schedule:, next_due_at: date, **attrs)
  end

  def messages(user = me) = user.notifications.newest_first.map(&:message)

  describe "overdue notices" do
    it "goes out 1 day and 5 days overdue" do
      due(-1, title: "Mop")
      due(-5, title: "Dust")

      # Unassigned, so both of us hear
      expect(described_class.send_due!).to eq(4)
      expect(messages).to contain_exactly(
        "“Mop” in Home is 1 day overdue.", "“Dust” in Home is 5 days overdue."
      )
    end

    it "catches up a day late, but not for tasks long overdue" do
      due(-2, title: "Two")
      due(-6, title: "Six")
      due(-3)
      due(-30)

      described_class.send_due!
      expect(messages).to contain_exactly(
        "“Two” in Home is 2 days overdue.", "“Six” in Home is 6 days overdue."
      )
    end

    it "isn't sent twice, even once the notification is deleted" do
      due(-1)

      described_class.send_due!
      me.notifications.destroy_all
      travel 1.hour
      expect(described_class.send_due!).to eq(0)
      expect(me.notifications).to be_empty
    end

    it "goes out again for the next due date" do
      item = due(-1, value: 1, unit: "weeks")
      described_class.send_due!

      item.complete!(at: 8.days.ago)
      described_class.send_due!

      expect(me.notifications.count).to eq(2)
    end

    it "follows a snoozed task to its new due date" do
      item = due(-1)
      described_class.send_due!

      item.snooze!(to: 1.day.from_now)
      expect(described_class.send_due!).to eq(0)

      travel 2.days
      described_class.send_due!
      expect(me.notifications.count).to eq(2)
    end

    it "can be turned off for each stage" do
      due(-1, title: "One")
      due(-5, title: "Five")
      me.update!(notify_overdue_1_day: false)
      housemate.update!(notify_overdue_5_days: false)

      described_class.send_due!
      expect(messages).to eq([ "\u201CFive\u201D in Home is 5 days overdue." ])
      expect(messages(housemate)).to eq([ "\u201COne\u201D in Home is 1 day overdue." ])
    end

    it "leaves reminders on when overdue notices are off" do
      me.update!(notify_overdue_1_day: false, notify_overdue_5_days: false)
      due(1, unit: "months")

      described_class.send_due!
      expect(me.notifications.count).to eq(1)
    end

    it "doesn't count tasks that are done or in the recovery bin" do
      due(-1, next_due_at: nil)
      due(-1).destroy

      expect(described_class.send_due!).to eq(0)
    end
  end

  describe "reminders for long-term tasks" do
    it "reminds about monthly tasks the day before" do
      due(1, unit: "months", title: "Filter")
      due(2, unit: "months")

      described_class.send_due!
      expect(messages).to eq([ "“Filter” in Home is due tomorrow." ])
    end

    it "reminds about yearly tasks a week before" do
      due(7, unit: "years", title: "Gutters")
      due(8, unit: "years")

      described_class.send_due!
      expect(messages).to eq([ "“Gutters” in Home is due in 7 days." ])
    end

    it "doesn't remind about tasks repeating more often than monthly" do
      due(1, unit: "weeks", value: 6)
      due(1, unit: "days", value: 40)

      expect(described_class.send_due!).to eq(0)
    end

    it "doesn't remind about one-offs, coming up or overdue" do
      due(1, unit: "never")
      due(-1, unit: "never")
      due(-5, unit: "never")

      expect(described_class.send_due!).to eq(0)
    end
  end

  describe "who hears about it" do
    it "tells the assignee only" do
      due(-1, assignee: housemate)
      due(-1, assignee: me)

      described_class.send_due!
      expect(me.notifications.count).to eq(1)
      expect(housemate.notifications.count).to eq(1)
    end

    it "tells each of several assignees, and nobody else" do
      third = create(:user, name: "Third")
      home.users << third
      due(-1, assignee_ids: [ me.id, housemate.id ])

      described_class.send_due!
      expect([ me, housemate, third ].map { |user| user.notifications.count }).to eq([ 1, 1, 0 ])
    end

    it "tells everyone about unassigned tasks" do
      due(-1)

      described_class.send_due!
      expect(me.notifications.count).to eq(1)
      expect(housemate.notifications.count).to eq(1)
    end

    it "leaves out households they've muted" do
      due(-1)
      me.household_memberships.where(household: home).update_all(reminders_muted: true)

      described_class.send_due!
      expect(me.notifications.count).to eq(0)
      expect(housemate.notifications.count).to eq(1)
    end

    it "catches up once a household is unmuted, like other settings" do
      due(-1)
      me.household_memberships.where(household: home).update_all(reminders_muted: true)
      described_class.send_due!

      me.household_memberships.where(household: home).update_all(reminders_muted: false)
      described_class.send_due!
      expect(me.notifications.count).to eq(1)
    end

    it "leaves out tasks they've asked not to be reminded about, for them only" do
      muted = due(-1, title: "Muted")
      due(-1, title: "Other")
      me.mute_reminders_for!(muted)

      described_class.send_due!
      expect(messages).to eq([ "“Other” in Home is 1 day overdue." ])
      expect(housemate.notifications.count).to eq(2)
    end

    it "catches up once a task's reminders are back on" do
      item = due(-1)
      me.mute_reminders_for!(item)
      me.mute_reminders_for!(item)
      described_class.send_due!

      me.mute_reminders_for!(item, muted: false)
      described_class.send_due!
      expect(me.notifications.count).to eq(1)
    end

    it "leaves out other households" do
      create(:timeline_item, household: create(:household), next_due_at: 1.day.ago, schedule: { "every" => 1, "unit" => "days" })

      expect(described_class.send_due!).to eq(0)
    end
  end

  describe "timing" do
    it "waits until each person's own hour, in their time zone" do
      me.update!(notification_hour: 11)
      due(-1)

      described_class.send_due!
      expect(me.notifications).to be_empty
      # No time zone set: UTC, where it's already 3pm
      expect(housemate.notifications.count).to eq(1)

      travel 1.hour
      described_class.send_due!
      expect(me.notifications.count).to eq(1)
    end

    it "counts days in their own time zone" do
      # 11pm the night before in New York is already the 10th in UTC
      due(-1, next_due_at: Time.find_zone("America/New_York").local(2026, 12, 9, 23))

      described_class.send_due!
      expect(messages).to eq([ "“Task” in Home is 1 day overdue." ])
    end
  end

  it "pushes each notification" do
    due(-1)

    expect { described_class.send_due! }.to have_enqueued_job(PushNotificationJob).twice
  end

  it "clears out old records" do
    old = described_class.create!(user: me, timeline_item: due(-1), stage: "overdue_1", due_at: 1.day.ago,
      created_at: 61.days.ago)

    described_class.send_due!
    expect(described_class.exists?(old.id)).to be(false)
  end
end
