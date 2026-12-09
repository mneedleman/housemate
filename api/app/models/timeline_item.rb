# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  assignee_ids      :integer          default([]), not null, is an Array
#  body              :text
#  deleted_at        :datetime
#  frequency_unit    :integer          default("days")
#  frequency_value   :integer
#  last_completed_at :datetime
#  next_due_at       :datetime
#  private           :boolean          default(FALSE), not null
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
class TimelineItem < ApplicationRecord
  # Deleting moves it to the household's recovery bin (see RecoveryBinQueryType); default
  # queries leave it out. after_restore_commit lets restoring broadcast like any other change.
  acts_as_paranoid after_restore_commit: true

  belongs_to :household
  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  validates :user, presence: true, on: :create
  # Optional: who's responsible for it, any number of household members (user ids, in the order
  # they were added). Like a rotation's members there's no foreign key, so they're taken out when
  # they leave the household (Household) or delete their account (User).
  before_validation { self.assignee_ids = (assignee_ids || []).map(&:to_i).uniq }
  validate :assignees_in_household

  # Private: only whoever added it can see it, the household's owner included. It's theirs alone,
  # so it's never assigned to anyone, and it's deleted when they leave the household (Household)
  # or delete their account (User).
  before_validation { self.assignee_ids = [] if private? }
  validate :private_needs_creator

  # What someone can see in their households: everything shared, plus their own private tasks
  scope :visible_to, ->(user) { where(private: false).or(where(user_id: user.id)) }
  scope :assigned_to, ->(user) { where("timeline_items.assignee_ids @> ARRAY[?]::integer[]", user.id) }
  scope :unassigned, -> { where(assignee_ids: []) }

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "timelineItems"

  validates :title, presence: true, length: { maximum: 200 }
  validates :body, length: { maximum: 5000 }

  # Which reminders went out; deleted with it (by the database, so also on purge)
  has_many :task_reminders, dependent: nil

  # Kept while it's in the recovery bin (a soft delete runs dependent: :destroy, so that's not
  # used here); deleted only with the item itself, for good
  has_many :timeline_item_instances
  before_real_destroy { timeline_item_instances.delete_all(:delete_all) }

  # Optional: people who take turns at it (Rotation). Kept while it's in the recovery bin, like
  # the instances above; the database deletes it with the item for good. While it rotates, it's
  # assigned to one person only: whoever's turn it is.
  has_one :rotation, dependent: nil, inverse_of: :timeline_item
  validate :assignee_in_rotation
  after_save :follow_assignee_in_rotation
  # A private task is only ever its owner's, so there's nobody to take turns with
  after_save { rotation.destroy! if private? && rotation&.persisted? }

  enum :frequency_unit, [
    :days,
    :weeks,
    :months,
    :years
  ]

  # Repeating this rarely, it's easy to forget: those due soon get a heads-up this many days ahead
  REMINDER_LEAD_DAYS = { "months" => 1, "years" => 7 }.freeze

  def reminder_lead_days
    REMINDER_LEAD_DAYS[frequency_unit] if frequency_value.present?
  end

  def assignees
    users = User.where(id: assignee_ids).index_by(&:id)
    assignee_ids.filter_map { |id| users[id] }
  end

  def assignees=(users)
    self.assignee_ids = users.map(&:id)
  end

  # Shorthands for one person (or nobody): taking turns, there's only ever one. Reading gives the
  # first of several.
  def assignee_id = assignee_ids.first

  def assignee_id=(id)
    self.assignee_ids = id.present? ? [ id.to_i ] : []
  end

  def assignee = assignee_id && User.find_by(id: assignee_id)

  def assignee=(user)
    self.assignee_id = user&.id
  end

  def assigned_to?(user) = assignee_ids.include?(user.id)

  # Takes someone off it, leaving anyone else on it (they left the household or deleted their account)
  def unassign!(user)
    update!(assignee_ids: assignee_ids - [ user.id ]) if assigned_to?(user)
  end

  def frequency_unit_formatted
    return "" if frequency_value.blank?
    return frequency_unit.singularize if frequency_value < 2

    frequency_unit
  end

  def frequency
    "#{frequency_value} #{frequency_unit_formatted}"
  end

  # When it's next due. Completing schedules it one interval out. A new item without a chosen
  # date gets one interval after its last-done date. Changing how often it repeats reschedules
  # it from the last completion. Editing the last-done date on its own leaves it alone.
  before_save :schedule_next_due, unless: :next_due_at_changed?

  # Taking turns, it then passes to whoever's next
  def complete!(at: Time.current)
    transaction do
      update!(last_completed_at: at, next_due_at: interval && at + interval)
      rotation&.advance!
    end
  end

  class CompletedSince < StandardError; end

  # Takes back the completion made at completed_at, putting the dates back as they were before
  # it. Refused once it's been completed again since, so nobody else's completion is lost.
  # (Timestamps reach the client to the second, hence the leeway.)
  def undo_complete!(completed_at:, last_completed_at:, next_due_at:)
    unless self.last_completed_at && (self.last_completed_at - completed_at).abs < 1
      raise CompletedSince, "It's been marked done again since"
    end

    transaction do
      update!(last_completed_at:, next_due_at:)
      # Completing passed it on, so it goes back to whoever had it
      rotation&.step_back!
    end
  end

  # Has these people (user ids, in order) take turns at it, starting with `start`, who must be
  # one of them. Without one it starts with whoever it's assigned to if they're among them,
  # otherwise the first. An empty list stops it rotating; whoever has it keeps it.
  def rotate_between!(user_ids, start: nil)
    user_ids = user_ids.map(&:to_i)
    if start && user_ids.any? && !user_ids.include?(start.to_i)
      errors.add(:assignee, "must be someone in the rotation")
      raise ActiveRecord::RecordInvalid, self
    end

    transaction do
      if user_ids.empty?
        rotation&.destroy!
      else
        start = user_ids.index(start&.to_i || assignee_id) || 0
        (rotation || build_rotation).update!(user_ids:, current_index: start)
        update!(assignee_id: user_ids[start])
      end
      # Members see the change even when the assignee stays the same
      touch
    end
    association(:rotation).reset
    self
  end

  class CannotSnooze < StandardError; end
  class ChangedSince < StandardError; end

  # How far ahead a task can be snoozed
  MAX_SNOOZE = 1.year

  # Puts it off until `to` without marking it done: only the due date moves, so the next completion
  # still schedules from when it's actually done. Reminders follow the new date, since they're
  # recorded per due date (TaskReminder). Never brings a task forward.
  def snooze!(to:, now: Time.current)
    raise CannotSnooze, "It has no due date to put off" if next_due_at.nil?
    raise CannotSnooze, "Pick a date after it's due" if to <= [ now, next_due_at ].max
    raise CannotSnooze, "It can be put off a year at most" if to > now + MAX_SNOOZE

    update!(next_due_at: to)
  end

  # Takes back the snooze to snoozed_until, putting back the due date it had before. Refused once
  # the due date has changed since (completed, edited or snoozed again), so nobody's change is lost.
  # (Timestamps reach the client to the second, hence the leeway.)
  def undo_snooze!(snoozed_until:, next_due_at:)
    unless self.next_due_at && (self.next_due_at - snoozed_until).abs < 1
      raise ChangedSince, "Its due date has changed since"
    end

    update!(next_due_at:)
  end

  # Takes it out of the recovery bin. Whoever it was assigned to may have left the household
  # meanwhile (leaving only unassigns live tasks), so they're no longer responsible for it.
  def restore_from_bin!
    transaction do
      restore!
      members = household.users.where(id: assignee_ids).pluck(:id)
      update!(assignee_ids: assignee_ids & members) if (assignee_ids - members).any?
    end
    self
  end

  def interval
    return if frequency_value.blank? || frequency_unit.blank?

    frequency_value.public_send(frequency_unit)
  end

  private

  # While it rotates, it's always someone's turn: assigning it to someone in the rotation makes
  # it theirs (see follow_assignee_in_rotation), but it can't go to anyone else or to nobody
  def assignee_in_rotation
    return if private? || !will_save_change_to_assignee_ids? || !rotation&.persisted? || rotation.destroyed?
    return if assignee_ids.size == 1 && rotation.user_ids.include?(assignee_id)

    if assignee_ids.size > 1
      errors.add(:assignees, "can't be more than one person while it takes turns (stop it rotating to assign several)")
    else
      errors.add(:assignee, "must be someone in the task's rotation (stop it rotating to assign it to anyone else)")
    end
  end

  def follow_assignee_in_rotation
    return unless saved_change_to_assignee_ids? && rotation&.persisted? && !rotation.destroyed?
    return if (index = rotation.user_ids.index(assignee_id)).nil? || index == rotation.current_index

    rotation.update!(current_index: index)
  end

  def private_needs_creator
    errors.add(:base, "Only tasks you added can be private") if private? && user.nil?
  end

  def assignees_in_household
    return if assignee_ids.empty? || !(will_save_change_to_assignee_ids? || will_save_change_to_household_id?)

    members = household ? household.users.where(id: assignee_ids).count : 0
    errors.add(:assignees, "must be members of the household") if members < assignee_ids.size
  end

  def schedule_next_due
    return unless new_record? || frequency_value_changed? || frequency_unit_changed?
    # Never done: keep whatever first due date was chosen
    return if last_completed_at.blank?

    # Without a frequency there's nothing to schedule, so it's no longer due
    self.next_due_at = interval && last_completed_at + interval
  end
end
