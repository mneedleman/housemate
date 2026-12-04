# == Schema Information
#
# Table name: leftovers
#
#  id           :bigint           not null, primary key
#  allergens    :string
#  deleted_at   :datetime
#  name         :string
#  trash_by     :datetime
#  use_by       :datetime
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  household_id :bigint           not null
#  user_id      :bigint
#
# Indexes
#
#  index_leftovers_on_deleted_at    (deleted_at)
#  index_leftovers_on_household_id  (household_id)
#  index_leftovers_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
class Leftover < ApplicationRecord
  # Deleting (or marking it eaten) moves it to the household's recovery bin (see
  # RecoveryBinQueryType); default queries leave it out
  acts_as_paranoid after_restore_commit: true

  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  validates :user, presence: true, on: :create

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "leftovers"
  belongs_to :household

  validates :name, presence: true, length: { maximum: 200 }
  validates :allergens, length: { maximum: 500 }
end
