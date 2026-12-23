# Something paid for: a plan for a household, or a plan or add-on for one person. What each product
# includes is in Plans. Granted by a system admin for now (rails plans:grant); billing will write
# these too, with its own source and external_id.
#
# Kept when its household or person is deleted, as a record of what was paid for (for refunds and
# support): owner_id then names one that's gone, and it's never in effect for anyone.
# == Schema Information
#
# Table name: entitlements
#
#  id          :bigint           not null, primary key
#  ends_at     :datetime
#  note        :text
#  owner_type  :string           not null
#  product     :string           not null
#  source      :string           default("manual"), not null
#  starts_at   :datetime         not null
#  created_at  :datetime         not null
#  updated_at  :datetime         not null
#  external_id :string
#  owner_id    :bigint           not null
#
# Indexes
#
#  index_entitlements_on_owner                   (owner_type,owner_id)
#  index_entitlements_on_source_and_external_id  (source,external_id) UNIQUE WHERE (external_id IS NOT NULL)
#
class Entitlement < ApplicationRecord
  SOURCES = %w[manual stripe apple google].freeze

  # Optional so a record whose owner has been deleted can still be ended or corrected
  belongs_to :owner, polymorphic: true, optional: true

  validates :product, inclusion: { in: ->(_) { Plans::PRODUCTS.keys }, message: "isn't a product (Plans::PRODUCTS)" }
  validates :source, inclusion: { in: SOURCES }
  validates :owner_type, inclusion: { in: %w[Household User] }
  validates :owner, presence: true, on: :create
  validates :starts_at, presence: true
  validate { errors.add(:ends_at, "must be after it starts") if ends_at && starts_at && ends_at <= starts_at }
  validate { errors.add(:owner, "can't be a kid: kids don't have accounts") if owner.is_a?(User) && owner.child? }

  before_validation { self.starts_at ||= Time.current }

  # In effect now: started, and not ended
  scope :active, ->(at = Time.current) { where(starts_at: ..at).merge(not_ended(at)) }
  # In effect now, or due to start later
  scope :not_ended, ->(at = Time.current) { where("ends_at IS NULL OR ends_at > ?", at) }

  def active?(at = Time.current) = starts_at <= at && (ends_at.nil? || ends_at > at)

  def started?(at = Time.current) = starts_at <= at

  # Ends it now, keeping the record of it. One that hasn't started yet never took effect, so there's
  # nothing to keep: it's deleted instead.
  def end!(at = Time.current)
    return destroy! unless started?(at)

    update!(ends_at: [ at, starts_at + 1.second ].max)
  end
end
