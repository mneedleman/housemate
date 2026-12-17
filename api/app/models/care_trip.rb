# == Schema Information
#
# Table name: care_trips
#
#  id           :bigint           not null, primary key
#  ends_on      :date             not null
#  message      :text
#  share_token  :string           not null
#  sitter_name  :string           not null
#  sitter_phone :string
#  starts_on    :date             not null
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  household_id :bigint           not null
#  user_id      :bigint
#
# Indexes
#
#  index_care_trips_on_household_id              (household_id)
#  index_care_trips_on_household_id_and_ends_on  (household_id,ends_on)
#  index_care_trips_on_share_token               (share_token) UNIQUE
#  index_care_trips_on_user_id                   (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
# Someone looking after a household's pets, or its kids (a babysitter), while it's away. Its share
# token opens a read-only care sheet for the sitter, no account needed, until the day after the
# trip ends. With kids on it, the link stops at the end of the last day instead: what it shows
# about them (their care info, by first name and age) shouldn't outlast the babysitting.
class CareTrip < ApplicationRecord
  # Days after the trip ends that the care sheet link keeps working, for a late flight home
  LINK_GRACE = 1.day

  belongs_to :household
  # Blank once the account that planned it is deleted
  belongs_to :user, optional: true
  has_many :care_trip_pets, dependent: :delete_all
  has_many :pets, -> { order(:name) }, through: :care_trip_pets
  has_many :care_trip_children, dependent: :delete_all
  has_many :children, -> { order(:name) }, through: :care_trip_children

  has_secure_token :share_token, length: 32

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "careTrip"

  normalizes :sitter_name, :sitter_phone, :message, with: ->(value) { value.strip.presence }

  # Not over yet: under way or still to come
  scope :current, -> { where("ends_on >= ?", Date.current) }

  validates :sitter_name, presence: true, length: { maximum: 100 }
  validates :sitter_phone, length: { maximum: 40 }
  validates :message, length: { maximum: 2000 }
  validates :starts_on, :ends_on, presence: true
  validate :ends_after_start
  validate :pets_in_household
  validate :children_in_household

  def self.find_by_share_token(token)
    return if token.blank?

    trip = find_by(share_token: token)
    trip if trip&.link_open?
  end

  def link_open?
    Date.current <= ends_on + (children.any? ? 0 : LINK_GRACE)
  end

  private

  def ends_after_start
    errors.add(:ends_on, "can't be before the start") if starts_on && ends_on && ends_on < starts_on
  end

  def children_in_household
    return if children.empty?

    errors.add(:children, "must be kids in this household") if
      children.any? { |kid| !kid.child? } || household.users.where(id: children.map(&:id)).count < children.size
  end

  def pets_in_household
    errors.add(:pets, "must be in this household") if pets.any? { |pet| pet.household_id != household_id }
  end
end
