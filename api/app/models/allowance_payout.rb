# Points a kid has been paid for, in money or a reward. What they've earned (points on the tasks
# they've done, TimelineItemInstance#points) less what's been paid out is their balance, per household.
class AllowancePayout < ApplicationRecord
  belongs_to :household
  belongs_to :child, class_name: "User"
  belongs_to :paid_by, class_name: "User", optional: true

  validates :points, numericality: { only_integer: true, greater_than: 0, less_than: 1_000_000 }
  validates :note, length: { maximum: 200 }
  normalizes :note, with: ->(note) { note.strip.presence }

  after_commit { HouseholdChannel.changed(household_id, "children") }
end
