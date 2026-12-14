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

  # Each list's fields, the first of which every entry needs. notes is a plain list of strings.
  LISTS = {
    feeding: %w[food time amount notes],
    medications: %w[name dose schedule notes],
    routine: %w[task time],
    contacts: %w[name role phone address notes],
    supplies: %w[item where]
  }.freeze
  MAX_ENTRIES = 30
  MAX_TEXT = 500

  belongs_to :household
  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  has_many :care_trip_pets, dependent: :delete_all

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "pets"

  normalizes :name, :breed, :weight, :allergies, :microchip, with: ->(value) { value.strip.presence }
  LISTS.each_key do |list|
    normalizes list, with: ->(entries) { Pet.clean_entries(entries, LISTS[list]) }
  end
  normalizes :notes, with: ->(notes) { Array(notes).filter_map { |note| note.to_s.strip.presence } }

  validates :name, presence: true, length: { maximum: 100 }
  validates :species, inclusion: { in: SPECIES }
  validates :breed, :weight, :microchip, length: { maximum: 100 }
  validates :allergies, length: { maximum: MAX_TEXT }
  validate :lists_fit

  # Trims every field, drops empty ones and entries with nothing in them, and keeps only known keys
  def self.clean_entries(entries, fields)
    Array(entries).filter_map do |entry|
      entry = entry.to_h.stringify_keys
      cleaned = fields.to_h { |field| [ field, entry[field].to_s.strip.presence ] }.compact
      cleaned.presence
    end
  end

  private

  def lists_fit
    LISTS.each do |list, (required, *)|
      entries = self[list]
      errors.add(list, "can have at most #{MAX_ENTRIES} entries") if entries.size > MAX_ENTRIES
      errors.add(list, "needs a #{required} for every entry") if entries.any? { |entry| entry[required].blank? }
      errors.add(list, "is too long") if entries.any? { |entry| entry.values.any? { |value| value.length > MAX_TEXT } }
    end
    errors.add(:notes, "can have at most #{MAX_ENTRIES} entries") if notes.size > MAX_ENTRIES
    errors.add(:notes, "is too long") if notes.any? { |note| note.length > MAX_TEXT }
  end
end
