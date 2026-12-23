# == Schema Information
#
# Table name: households
#
#  id                :bigint           not null, primary key
#  name              :string           not null
#  point_value_cents :integer
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  owner_id          :bigint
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
  # Feature flags can be turned on for particular households (Features)
  include Flipper::Identifier
  # Someone leaving or being removed is no longer responsible for its tasks, and their private
  # tasks there are deleted
  has_and_belongs_to_many :users, after_remove: :release_tasks
  # Optional only for households that predate owners and had no members to inherit it
  belongs_to :owner, class_name: "User", optional: true
  validates :name, presence: true, length: { maximum: 100 }
  validates :owner, presence: true, on: :create
  # Deleted for good with it, recovery bin included: a soft delete would leave them pointing
  # at a household that no longer exists
  has_many :timeline_items
  has_many :leftovers
  # Its shared shopping list; the database deletes it with the household
  has_many :shopping_items, dependent: nil
  # The database deletes these with it (on_delete: :cascade)
  has_many :pets
  has_many :care_trips
  before_destroy :destroy_items_for_good
  has_many :invitations, dependent: :destroy
  # Kept after it's deleted; they carry its name
  has_many :notifications, dependent: :nullify
  # Members who have this as their current household; cleared before it's deleted
  has_many :current_users, class_name: "User", foreign_key: :household_id,
    inverse_of: :household, dependent: :nullify

  has_many :rotations, through: :timeline_items
  has_many :allowance_payouts, dependent: nil
  # Its plan (Plans): what it's paid for. Left in place when the household is deleted, as a record
  # of what was paid for (Entitlement).
  has_many :entitlements, as: :owner, dependent: nil

  # What a kid's point is worth here, in cents (AllowancePayout); nil: points aren't money
  validates :point_value_cents, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 10_000 },
    allow_nil: true

  # Kids who are only here go with it: nobody could see them anymore
  before_destroy { @kid_ids = users.kids.ids }
  after_destroy do
    next if @kid_ids.blank?

    User.kids.where(id: @kid_ids).where.not(id: HouseholdMembership.select(:user_id)).find_each(&:destroy_child!)
  end

  def owned_by?(user)
    user.present? && owner_id == user.id
  end

  # Members who aren't kids: they sign in, own households and check kids' tasks
  def adults = users.adults
  def kids = users.kids

  private

  def destroy_items_for_good
    timeline_items.with_deleted.find_each(&:really_destroy!)
    leftovers.with_deleted.find_each(&:really_destroy!)
  end

  # One at a time (households have few tasks) so each change is broadcast to members.
  # They're taken out of rotations first, recovery bin included, so a task that was theirs passes
  # to whoever's next rather than being unassigned (see Rotation#remove_member!).
  # Private tasks go for good, recovery bin included: nobody else could ever see or restore them.
  def release_tasks(user)
    Rotation.where(timeline_item_id: timeline_items.with_deleted.select(:id)).with_member(user)
      .find_each { |rotation| rotation.remove_member!(user) }
    timeline_items.assigned_to(user).find_each { |item| item.unassign!(user) }
    timeline_items.with_deleted.where(user:, private: true).find_each(&:really_destroy!)
    # Suggestions about a household they've left no longer apply, nor do their notes in the bell
    # (one at a time, so their bell refreshes; the suggestions go directly, without clear_notification)
    Notification.where(user:, household: self, kind: "suggestion").destroy_all
    Suggestion.where(user:, household: self).delete_all
  end
end
