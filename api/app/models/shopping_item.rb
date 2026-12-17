# Something on a household's shared shopping list. Anyone in the household can add, change, tick
# off or remove items. Ticked off (bought), it stays a while in "Got it", so it can be unticked,
# then drops off the list; bought items are kept for KEEP_FOR, for one-tap re-adding of what's
# bought often (.usual_names).
# == Schema Information
#
# Table name: shopping_items
#
#  id           :bigint           not null, primary key
#  bought_at    :datetime
#  name         :string           not null
#  note         :string
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  bought_by_id :bigint
#  household_id :bigint           not null
#  user_id      :bigint
#
# Indexes
#
#  index_shopping_items_on_bought_by_id                (bought_by_id)
#  index_shopping_items_on_household_id                (household_id)
#  index_shopping_items_on_household_id_and_bought_at  (household_id,bought_at)
#  index_shopping_items_on_user_id                     (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (bought_by_id => users.id) ON DELETE => nullify
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
class ShoppingItem < ApplicationRecord
  # How long bought items show on the list, under "Got it"
  SHOW_BOUGHT_FOR = 2.days
  # How long bought items are kept, for .usual_names
  KEEP_FOR = 90.days
  MAX_LENGTH = 200

  belongs_to :household
  # Blank once their account is deleted
  belongs_to :user, optional: true
  belongs_to :bought_by, class_name: "User", optional: true
  validates :user, presence: true, on: :create

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "shoppingList"

  normalizes :name, with: ->(value) { value.squish }
  normalizes :note, with: ->(value) { value.squish.presence }
  validates :name, presence: true, length: { maximum: MAX_LENGTH }
  validates :note, length: { maximum: MAX_LENGTH }

  scope :to_buy, -> { where(bought_at: nil) }
  scope :bought, -> { where.not(bought_at: nil) }
  # What the list shows: everything still to buy, and what was bought lately
  scope :on_list, ->(now = Time.current) { to_buy.or(where(bought_at: (now - SHOW_BOUGHT_FOR)..)) }
  scope :named, ->(name) { where("lower(name) = ?", name.to_s.squish.downcase) }

  # Names bought most often lately that aren't on the list to buy now, for re-adding in one tap
  def self.usual_names(household, limit: 8, now: Time.current)
    to_buy_now = household.shopping_items.to_buy.pluck(:name).map(&:downcase)
    household.shopping_items.bought.where(bought_at: (now - KEEP_FOR)..)
      .group("lower(name)").order(Arel.sql("count(*) DESC, max(bought_at) DESC"))
      .limit(limit + to_buy_now.size)
      .pluck(Arel.sql("max(name)"), Arel.sql("lower(name)"))
      .reject { |_, lower| to_buy_now.include?(lower) }
      .first(limit).map(&:first)
  end

  # Drops bought items past KEEP_FOR. Run with the hourly reminders.
  def self.prune!(now: Time.current)
    bought.where(bought_at: ...now - KEEP_FOR).delete_all
  end

  def bought? = bought_at.present?

  # Already ticked off, it stays as it was: whoever bought it first keeps the credit
  def mark_bought!(by:, at: Time.current)
    update!(bought_at: at, bought_by: by) unless bought_at
  end

  def unmark_bought!
    update!(bought_at: nil, bought_by: nil)
  end
end
