# == Schema Information
#
# Table name: timeline_item_instances
#
#  id               :bigint           not null, primary key
#  assignee_ids     :integer          default([]), not null, is an Array
#  completed_at     :datetime
#  points           :integer
#  scheduled_for    :datetime
#  skipped_at       :datetime
#  snoozed_at       :datetime
#  snoozed_until    :datetime
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  timeline_item_id :bigint           not null
#  user_id          :bigint
#
# Indexes
#
#  idx_on_timeline_item_id_scheduled_for_0662a50ee2         (timeline_item_id,scheduled_for)
#  index_timeline_item_instances_on_user_id_and_created_at  (user_id,created_at)
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id)
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
require 'rails_helper'

# A task's history: one row for each completion, skip and snooze, written with the change itself
RSpec.describe TimelineItemInstance, type: :model do
  let(:household) { create(:household) }
  let(:alex) { create(:user, household:, households: [ household ]) }
  let(:sam) { create(:user, household:, households: [ household ]) }
  let(:due) { Time.utc(2026, 3, 3, 12) }
  let(:item) do
    create(:timeline_item, household:, user: alex, assignee: alex, schedule: { "every" => 1, "unit" => "weeks" },
      last_completed_at: due - 1.week, next_due_at: due)
  end

  around { |example| travel_to(Time.utc(2026, 3, 4, 9)) { example.run } }

  describe "completing" do
    it "records who did it, when, the due date it was done for and who it was assigned to" do
      item.complete!(by: sam)

      expect(item.timeline_item_instances.sole).to have_attributes(
        user: sam, completed_at: Time.current, scheduled_for: due, assignee_ids: [ alex.id ]
      )
      expect(item.timeline_item_instances.sole.lateness).to eq(21.hours)
    end

    it "records who had it before a rotation passes it on" do
      item.rotate_between!([ alex.id, sam.id ], start: alex.id)
      item.complete!(by: alex)

      expect(item.reload.assignee_ids).to eq([ sam.id ])
      expect(item.timeline_item_instances.sole.assignee_ids).to eq([ alex.id ])
    end

    it "records a one-off's completion too" do
      item.update!(schedule: nil)
      item.complete!(by: alex)

      expect(item.timeline_item_instances.completions.count).to eq(1)
    end

    it "forgets it when the completion is undone" do
      item.complete!(by: alex)
      item.undo_complete!(completed_at: Time.current, last_completed_at: due - 1.week, next_due_at: due)

      expect(item.timeline_item_instances.count).to eq(0)
    end
  end

  describe "snoozing" do
    it "records the due date it was put off from and until when" do
      item.snooze!(to: due + 3.days, by: sam)

      expect(item.timeline_item_instances.sole).to have_attributes(
        user: sam, snoozed_at: Time.current, snoozed_until: due + 3.days, scheduled_for: due
      )
    end

    it "forgets it when the snooze is undone, keeping earlier ones" do
      item.snooze!(to: due + 2.days, by: alex)
      item.snooze!(to: due + 4.days, by: alex)
      item.undo_snooze!(snoozed_until: due + 4.days, next_due_at: due + 2.days)

      expect(item.timeline_item_instances.sole.snoozed_until).to eq(due + 2.days)
    end
  end

  it "records who skipped it" do
    item.skip!(by: sam)

    expect(item.timeline_item_instances.sole).to have_attributes(user: sam, skipped_at: Time.current, scheduled_for: due)
  end

  describe "deleting an account" do
    before do
      household.update!(owner: alex)
      item.update!(assignee_ids: [ alex.id, sam.id ])
      item.complete!(by: sam)
      sam.destroy_account!
    end

    it "keeps the history without them" do
      expect(item.timeline_item_instances.sole).to have_attributes(user_id: nil, assignee_ids: [ alex.id ])
    end
  end

  describe "#on_time? and #days_late" do
    let(:task) { create(:timeline_item, time_zone: "America/New_York") }

    def done(due:, at:) = TimelineItemInstance.new(timeline_item: task, scheduled_for: due, completed_at: at)

    it "without a due time, counts the whole day it was due, in the task's time zone" do
      # Due Dec 1 in New York; done at 11pm there (4am UTC the next day)
      expect(done(due: Time.utc(2026, 12, 1, 5), at: Time.utc(2026, 12, 2, 4))).to have_attributes(on_time?: true, days_late: 0)
      expect(done(due: Time.utc(2026, 12, 1, 5), at: Time.utc(2026, 12, 3, 15))).to have_attributes(on_time?: false, days_late: 2)
    end

    it "with a due time, is late once it's passed" do
      task.update!(due_time: "18:00")

      expect(done(due: Time.utc(2026, 12, 1, 23), at: Time.utc(2026, 12, 1, 22))).to have_attributes(on_time?: true, days_late: 0)
      expect(done(due: Time.utc(2026, 12, 1, 23), at: Time.utc(2026, 12, 2, 1))).to have_attributes(on_time?: false, days_late: 0)
    end

    it "is nil without a due date, or for a skip" do
      expect(done(due: nil, at: Time.utc(2026, 12, 1)).on_time?).to be_nil
      expect(TimelineItemInstance.new(timeline_item: task, scheduled_for: Time.utc(2026, 12, 1), skipped_at: Time.utc(2026, 12, 1)).days_late).to be_nil
    end
  end
end
