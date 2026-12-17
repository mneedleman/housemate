# Time away. While it lasts, the tasks it covers aren't due: any due date that falls in it moves
# to the first one on or after the day it ends (a one-off, to that day), so nothing piles up as
# overdue. Reminders for them stop too (TaskReminder). See project-spikes.md, "Holiday pause".
#
# - A household pause (household_id) covers every task in the household, private ones included.
# - A person's pause (user_id) covers, in each of their households, their private tasks and the
#   ones assigned to them alone. Tasks shared with others stay active for the others, and on a
#   rotating task their turns pass to the next person (Rotation), keeping the order.
#
# Due dates are moved as soon as it's planned, and whenever a task gets a new one (TimelineItem
# keeps them clear of pauses). Each move is recorded (PausedDueDate), so changing the dates or
# ending it early puts them back first, then moves only what still falls in it. Ended early, a
# task carries on from that day: the due dates it passed over don't come back.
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
class Pause < ApplicationRecord
  # The longest one can be: a long trip, not a way to stop tasks for good
  MAX_DAYS = 92

  belongs_to :household, optional: true
  belongs_to :user, optional: true
  # Blank once their account is deleted
  belongs_to :created_by, class_name: "User", optional: true
  has_many :paused_due_dates, dependent: nil

  validates :starts_on, :ends_on, presence: true
  validate :household_or_person
  validate :ends_after_start
  validate :not_too_long
  validate :no_overlap

  # Not over yet: under way or still to come. A day's grace, as dates are local and the server's
  # day may be ahead of someone's.
  scope :current, -> { where(ends_on: (Date.current - 1)..) }
  scope :on, ->(date) { where(starts_on: ..date, ends_on: date..) }
  # What those in these households can see: the households' pauses, and their members' own
  scope :seen_in, ->(household_ids) {
    where(household_id: household_ids)
      .or(where(user_id: HouseholdMembership.where(household_id: household_ids).select(:user_id)))
  }

  # The pauses that would cover the task, if its due date fell in them
  def self.covering(item)
    person = item.paused_with_person_id
    scope = where(household_id: item.household_id)
    person ? scope.or(where(user_id: person)) : scope
  end

  # Whether they're away on `date`, by their own pause
  def self.away?(user_id, date) = where(user_id:).on(date).exists?

  # Whether a pause of theirs (their own, or one of their households') covered the time from
  # `from` to `to`, so coming back after it isn't a surprise to make a fresh start from
  def self.covered_absence?(user, from:, to:)
    where(user:).or(where(household_id: user.households.select(:id)))
      .where(starts_on: ..to.to_date, ends_on: from.to_date..).exists?
  end

  # The day before it ends, tells each person it's for what's due in the week after, once their
  # reminder hour comes (User#notification_hour). Run hourly with the reminders. Returns how many.
  def self.send_ending_notices!(now: Time.current)
    where(ends_on: (now.to_date - 1)..(now.to_date + 1)).includes(:household, :user)
      .sum { |pause| pause.people.count { |person| pause.send_ending_notice!(person, now:) } }
  end

  def send_ending_notice!(person, now: Time.current)
    zone = person.reminder_time_zone
    local = now.in_time_zone(zone)
    return false unless local.to_date == ends_on && local.hour >= person.notification_hour
    return false if Notification.where(user: person, kind: "pause_ending").where("params->>'pause_id' = ?", id.to_s).exists?

    week = resumes_on.in_time_zone(zone)...(resumes_on + 7).in_time_zone(zone)
    items = person.remindable_timeline_items.open.where(next_due_at: week)
    items = items.where(household_id:) if household_wide?
    Notification.pause_ending!(user: person, pause: self, due_this_week: items.count)
    true
  end

  after_save :reapply
  before_destroy { @released = take_back_moves }
  after_destroy { restore(@released) }
  after_commit :broadcast

  def household_wide? = household_id.present?

  def on?(date) = (starts_on..ends_on).cover?(date)

  # The day tasks are due again
  def resumes_on = ends_on + 1

  def started?(today = Date.current) = starts_on <= today

  # The tasks it covers, deleted ones aside
  def items
    if household_wide?
      TimelineItem.where(household_id:)
    else
      TimelineItem.where(household_id: user.households.select(:id))
        .where("(timeline_items.private AND timeline_items.user_id = :id) OR " \
          "(NOT timeline_items.private AND timeline_items.assignee_ids = ARRAY[:id]::integer[])", id: user_id)
        .where.not(id: Rotation.select(:timeline_item_id))
    end
  end

  # Rotating tasks whose next turn is theirs, due while they're away
  def rotating_items
    return TimelineItem.none if household_wide?

    TimelineItem.where(household_id: user.households.select(:id)).assigned_to(user)
      .where(id: Rotation.select(:timeline_item_id)).where.not(next_due_at: nil)
  end

  # Who it's for: everyone in the household, or the one person. Kids don't sign in, so they're left out.
  def people = (household_wide? ? household.users.to_a : [ user ]).reject(&:child?)

  # Who can change or end it: the person it's for (for a kid, their parents), or for a household, anyone in it
  def editable_by?(member)
    return member.households.exists?(id: household_id) if household_wide?

    user_id == member.id || (user.child? && member.guardian_of?(user))
  end

  private

  # Puts back the due dates it moved, then moves whatever falls in it now (so a change of dates
  # starts from where each task was due, not from where an older version of it moved it)
  def reapply
    restore(take_back_moves)
    move_due_dates
    pass_turns_on unless household_wide?
  end

  # Its recorded moves, forgotten: per task, the due date before the first move and after the last
  def take_back_moves
    moves = paused_due_dates.order(:created_at, :id).to_a
    PausedDueDate.where(pause_id: id).delete_all
    moves.group_by(&:timeline_item_id).transform_values { |list| [ list.first.due_at, list.last.moved_to ] }
  end

  # Each task back to its due date before the pause, if nothing's changed it since. Saving moves
  # it again if it still falls in a pause (this one with its new dates, or another).
  def restore(moves)
    return if moves.blank?

    TimelineItem.where(id: moves.keys).find_each do |item|
      due_at, moved_to = moves[item.id]
      next unless item.next_due_at && (item.next_due_at - moved_to).abs < 1

      item.update!(next_due_at: due_at)
    end
  end

  # Everything it covers that's due in it. The query's window is a day wider either side, as each
  # task's day is in its own time zone; TimelineItem#keep_clear_of_pauses decides.
  def move_due_dates
    window = (starts_on - 1).beginning_of_day..(resumes_on + 1).end_of_day
    items.where(next_due_at: window).find_each(&:keep_clear_of_pauses!)
  end

  # Turns that fall to them while they're away go to whoever's next
  def pass_turns_on
    rotating_items.includes(:rotation).find_each do |item|
      next unless on?(item.next_due_at.in_time_zone(item.zone).to_date) && item.rotation

      item.rotation.pass_over_away!(notify: true)
    end
  end

  def broadcast
    ids = household_wide? ? [ household_id ] : HouseholdMembership.where(user_id:).pluck(:household_id)
    ids.each do |id|
      HouseholdChannel.changed(id, "pauses")
      HouseholdChannel.changed(id, "timelineItems")
    end
  end

  def household_or_person
    errors.add(:base, "A pause is for a household or one person") if household_id.present? == user_id.present?
  end

  def ends_after_start
    errors.add(:ends_on, "can't be before the start") if starts_on && ends_on && ends_on < starts_on
  end

  def not_too_long
    return unless starts_on && ends_on && (ends_on - starts_on).to_i + 1 > MAX_DAYS

    errors.add(:ends_on, "can be up to #{MAX_DAYS} days after the start")
  end

  # The same household, or the same person, can't be away twice at once
  def no_overlap
    return unless starts_on && ends_on

    others = Pause.where(household_id:, user_id:).where(starts_on: ..ends_on, ends_on: starts_on..)
    others = others.where.not(id:) if persisted?
    errors.add(:base, "There's already a pause for some of those dates") if others.exists?
  end
end
