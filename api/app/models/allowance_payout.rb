# Points a kid has been paid for, in money or a reward. What they've earned (points on the tasks
# they've done, TimelineItemInstance#points) less what's been paid out is their balance, per household.
# == Schema Information
#
# Table name: allowance_payouts
#
#  id           :bigint           not null, primary key
#  amount_cents :integer
#  note         :string
#  points       :integer          not null
#  created_at   :datetime         not null
#  child_id     :bigint           not null
#  household_id :bigint           not null
#  paid_by_id   :bigint
#
# Indexes
#
#  index_allowance_payouts_on_child_id      (child_id)
#  index_allowance_payouts_on_household_id  (household_id)
#  index_allowance_payouts_on_paid_by_id    (paid_by_id)
#
# Foreign Keys
#
#  fk_rails_...  (child_id => users.id) ON DELETE => cascade
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (paid_by_id => users.id) ON DELETE => nullify
#
class AllowancePayout < ApplicationRecord
  belongs_to :household
  belongs_to :child, class_name: "User"
  belongs_to :paid_by, class_name: "User", optional: true

  validates :points, numericality: { only_integer: true, greater_than: 0, less_than: 1_000_000 }
  validates :note, length: { maximum: 200 }
  normalizes :note, with: ->(note) { note.strip.presence }

  after_commit { HouseholdChannel.changed(household_id, "children") }
end
