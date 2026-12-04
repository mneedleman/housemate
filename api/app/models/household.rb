# == Schema Information
#
# Table name: households
#
#  id         :bigint           not null, primary key
#  name       :string           not null
#  created_at :datetime         not null
#  updated_at :datetime         not null
#  owner_id   :bigint
#
# Indexes
#
#  index_households_on_owner_id  (owner_id)
#
# Foreign Keys
#
#  fk_rails_...  (owner_id => users.id)
#
class Household < ApplicationRecord
  # Someone leaving or being removed is no longer responsible for its tasks
  has_and_belongs_to_many :users, after_remove: :unassign_tasks
  # Optional only for households that predate owners and had no members to inherit it
  belongs_to :owner, class_name: "User", optional: true
  validates :name, presence: true, length: { maximum: 100 }
  validates :owner, presence: true, on: :create
  has_many :timeline_items, dependent: :destroy
  has_many :leftovers, dependent: :destroy
  has_many :invitations, dependent: :destroy
  # Kept after it's deleted; they carry its name
  has_many :notifications, dependent: :nullify
  # Members who have this as their current household; cleared before it's deleted
  has_many :current_users, class_name: "User", foreign_key: :household_id,
    inverse_of: :household, dependent: :nullify

  def owned_by?(user)
    user.present? && owner_id == user.id
  end

  private

  # One at a time (households have few tasks) so each change is broadcast to members
  def unassign_tasks(user)
    timeline_items.where(assignee: user).find_each { |item| item.update!(assignee: nil) }
  end
end
