require "bcrypt"
# == Schema Information
#
# Table name: users
#
#  id                  :bigint           not null, primary key
#  auth_version        :integer          default(0), not null
#  dynamic_item_colors :boolean          default(FALSE), not null
#  email               :string           not null
#  email_verified_at   :datetime
#  name                :string
#  password_digest     :string           not null
#  tokens              :json
#  created_at          :datetime         not null
#  updated_at          :datetime         not null
#  household_id        :bigint
#
# Indexes
#
#  index_users_on_email         (email) UNIQUE
#  index_users_on_household_id  (household_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#
class User < ApplicationRecord
  # Default validations: password required on create, at most 72 bytes (bcrypt's limit)
  has_secure_password
  validates :password, length: { minimum: 8 }, allow_nil: true

  # Stored and looked up lowercased, so "Me@Example.com" and "me@example.com" are one account
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, uniqueness: true, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :name, length: { maximum: 100 }

  # Emailed links. Each stops working once used: verifying sets email_verified_at, and
  # resetting changes the password's salt (which also signs out every session).
  # These tokens are signed, not encrypted, so they hold a hash of the email (the link
  # breaks if the address changes) rather than the address itself.
  generates_token_for :email_verification, expires_in: 2.days do
    [ OpenSSL::Digest::SHA256.hexdigest(email).first(16), email_verified_at ]
  end
  generates_token_for :password_reset, expires_in: 30.minutes do
    password_salt.last(10)
  end

  has_and_belongs_to_many :households
  belongs_to :household, optional: true
  has_many :timeline_items
  has_many :leftovers
  has_many :owned_households, class_name: "Household", foreign_key: :owner_id, inverse_of: :owner

  alias current_household household

  # A password change also drops live-update connections, which would otherwise outlive the
  # revoked tokens. Devices still signed in reconnect on their own with their new token.
  after_update_commit :disconnect_live_updates, if: :saved_change_to_password_digest?

  def email_verified?
    email_verified_at.present?
  end

  def verify_email!
    update!(email_verified_at: Time.current) unless email_verified?
  end

  # Revokes every auth token issued so far (see AuthToken)
  def revoke_sessions!
    increment!(:auth_version) # skips callbacks, so disconnect here
    disconnect_live_updates
  end

  # Creators can edit and delete their own items, but only while they're still in its household
  def editable_timeline_items
    timeline_items.where(household_id: households.select(:id))
  end

  # Leftovers are shared: anyone in a household can edit or delete its leftovers
  def household_leftovers
    Leftover.where(household_id: households.select(:id))
  end

  private

  def disconnect_live_updates
    ActionCable.server.remote_connections.where(current_user: self).disconnect
  end
end
