# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  body              :text
#  frequency_unit    :integer          default("days")
#  frequency_value   :integer
#  last_completed_at :datetime
#  next_due_at       :datetime
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  assignee_id       :bigint
#  household_id      :bigint           not null
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_id   (assignee_id)
#  index_timeline_items_on_household_id  (household_id)
#  index_timeline_items_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (assignee_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
class TimelineItem < ApplicationRecord
  belongs_to :household
  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  validates :user, presence: true, on: :create
  # Optional: who's responsible for it. Cleared when they leave the household or delete their account.
  belongs_to :assignee, class_name: "User", optional: true
  validate :assignee_in_household

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "timelineItems"

  validates :title, presence: true, length: { maximum: 200 }
  validates :body, length: { maximum: 5000 }

  has_many :timeline_item_instances, dependent: :destroy

  enum :frequency_unit, [
    :days,
    :weeks,
    :months
  ]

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

  def complete!(at: Time.current)
    update!(last_completed_at: at, next_due_at: interval && at + interval)
  end

  def interval
    return if frequency_value.blank? || frequency_unit.blank?

    frequency_value.public_send(frequency_unit)
  end

  private

  def assignee_in_household
    return if assignee.nil? || !(will_save_change_to_assignee_id? || will_save_change_to_household_id?)

    errors.add(:assignee, "must be a member of the household") unless household&.users&.include?(assignee)
  end

  def schedule_next_due
    return unless new_record? || frequency_value_changed? || frequency_unit_changed?
    # Never done: keep whatever first due date was chosen
    return if last_completed_at.blank?

    # Without a frequency there's nothing to schedule, so it's no longer due
    self.next_due_at = interval && last_completed_at + interval
  end
end
