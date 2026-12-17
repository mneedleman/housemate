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
# What happened to a task each time it was due: one row per completion, skip or snooze, saved in
# the same transaction as the change itself (TimelineItem#complete!, #skip!, #snooze!) and deleted
# when it's undone. scheduled_for is the due date it was acted on; assignee_ids, who it was
# assigned to at the time. Suggestions (Suggestions::Stats) are worked out from these.
class TimelineItemInstance < ApplicationRecord
  belongs_to :timeline_item, -> { with_deleted }
  # Who did it; blank once their account is deleted
  belongs_to :user, optional: true

  scope :completions, -> { where.not(completed_at: nil) }
  scope :skips, -> { where.not(skipped_at: nil) }
  scope :snoozes, -> { where.not(snoozed_at: nil) }
  # Done, skipped or snoozed within `period` (a range of times), by when it happened rather than
  # when it was recorded: a completion can be recorded for an earlier time (complete!(at:))
  scope :happened, ->(period) {
    where(Arel.sql("coalesce(completed_at, skipped_at, snoozed_at)").between(period))
  }

  def completion? = completed_at.present?
  def skip? = skipped_at.present?
  def snooze? = snoozed_at.present?

  # When it happened, whichever kind it is
  def acted_at = completed_at || skipped_at || snoozed_at

  # How long after its due date it was done (negative when early); nil without a due date
  def lateness
    completed_at - scheduled_for if completed_at && scheduled_for
  end

  # "done", "skipped" or "snoozed"
  def kind
    if completion? then "done"
    elsif skip? then "skipped"
    else "snoozed"
    end
  end

  # Whether it was done by when it was due: with a due time, by that time (to the second the client
  # sends); without one, on or before the day, in the task's time zone. Nil unless it's a completion
  # with a due date.
  def on_time?
    return unless completed_at && scheduled_for
    return completed_at <= scheduled_for + 1 if timeline_item.due_time

    days_late.zero?
  end

  # Whole days after the due date it was done, in the task's time zone (0 when on the day or
  # early). Nil unless it's a completion with a due date.
  def days_late
    return unless completed_at && scheduled_for

    zone = timeline_item.zone
    [ (completed_at.in_time_zone(zone).to_date - scheduled_for.in_time_zone(zone).to_date).to_i, 0 ].max
  end
end
