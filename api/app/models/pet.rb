# == Schema Information
#
# Table name: pets
#
#  id           :bigint           not null, primary key
#  allergies    :string
#  birthday     :date
#  breed        :string
#  contacts     :jsonb            not null
#  feeding      :jsonb            not null
#  medications  :jsonb            not null
#  microchip    :string
#  name         :string           not null
#  notes        :jsonb            not null
#  routine      :jsonb            not null
#  species      :string           not null
#  supplies     :jsonb            not null
#  weight       :string
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  household_id :bigint           not null
#  user_id      :bigint
#
# Indexes
#
#  index_pets_on_household_id  (household_id)
#  index_pets_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
# A household's pet and what whoever looks after it needs to know. Anyone in the household can
# see and change it. The care lists are stored as JSON and edited a whole section at a time.
class Pet < ApplicationRecord
  SPECIES = %w[dog cat bird fish reptile small other].freeze

  belongs_to :household
  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  has_many :care_trip_pets, dependent: :delete_all

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "pets"

  normalizes :name, :breed, :weight, :allergies, :microchip, with: ->(value) { value.strip.presence }
  # Each list's fields, the first of which every entry needs. notes is a plain list of strings.
  include CareLists
  care_lists(
    feeding: %w[food time amount notes],
    medications: %w[name dose schedule notes],
    routine: %w[task time],
    contacts: %w[name role phone address notes],
    supplies: %w[item where]
  )
  MAX_ENTRIES = CareLists::MAX_ENTRIES

  validates :name, presence: true, length: { maximum: 100 }
  validates :species, inclusion: { in: SPECIES }
  validates :breed, :weight, :microchip, length: { maximum: 100 }
  validates :allergies, length: { maximum: CareLists::MAX_TEXT }
end
