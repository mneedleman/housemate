# == Schema Information
#
# Table name: invitations
#
#  id             :bigint           not null, primary key
#  accepted_at    :datetime
#  canceled_at    :datetime
#  email          :string           not null
#  expires_at     :datetime         not null
#  token_digest   :string           not null
#  created_at     :datetime         not null
#  updated_at     :datetime         not null
#  accepted_by_id :bigint
#  household_id   :bigint           not null
#  inviter_id     :bigint           not null
#
# Indexes
#
#  index_invitations_on_accepted_by_id         (accepted_by_id)
#  index_invitations_on_household_id           (household_id)
#  index_invitations_on_inviter_id             (inviter_id)
#  index_invitations_on_token_digest           (token_digest) UNIQUE
#  index_invitations_open_per_household_email  (household_id,email) UNIQUE WHERE ((accepted_at IS NULL) AND (canceled_at IS NULL))
#
# Foreign Keys
#
#  fk_rails_...  (accepted_by_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (inviter_id => users.id)
#

# An emailed invitation to join a household. The link carries a random token; only its
# SHA-256 digest is stored, so database access alone can't produce a working link.
class Invitation < ApplicationRecord
  EXPIRES_IN = 7.days
  # Invitations that were never accepted are deleted this long after they expire or are canceled
  # (purge_stale!, run daily), so the email address of someone who didn't join isn't kept for
  # good. Until then, opening the link still says it expired or was canceled, not that it's
  # unknown. Accepted ones are kept: their email is the account's own.
  KEEP_CLOSED_FOR = 30.days

  class NotAcceptable < StandardError; end

  belongs_to :household
  belongs_to :inviter, class_name: "User"
  belongs_to :accepted_by, class_name: "User", optional: true

  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }

  # Open = not accepted or canceled (may still be expired)
  scope :open, -> { where(accepted_at: nil, canceled_at: nil) }
  scope :pending, -> { open.where("expires_at > ?", Time.current) }

  # Never accepted, and expired or canceled over KEEP_CLOSED_FOR ago
  scope :stale, -> {
    cutoff = KEEP_CLOSED_FOR.ago
    where(accepted_at: nil).where("expires_at < :cutoff OR canceled_at < :cutoff", cutoff:)
  }

  # Returns how many were deleted
  def self.purge_stale!
    stale.delete_all
  end

  # The plain token, only available on the instance that created it (for the email)
  attr_reader :token

  before_validation :generate_token, on: :create

  def self.digest(token)
    OpenSSL::Digest::SHA256.hexdigest(token.to_s)
  end

  def self.find_by_token(token)
    return if token.blank?

    find_by(token_digest: digest(token))
  end

  def status
    if accepted_at then "accepted"
    elsif canceled_at then "canceled"
    elsif expires_at <= Time.current then "expired"
    else "pending"
    end
  end

  def pending?
    status == "pending"
  end

  # Raises NotAcceptable with a user-facing message unless `user` may accept this invitation.
  def ensure_acceptable_by!(email)
    case status
    when "accepted" then raise NotAcceptable, "This invitation has already been used"
    when "canceled" then raise NotAcceptable, "This invitation was canceled"
    when "expired" then raise NotAcceptable, "This invitation has expired. Ask for a new one."
    end
    return if email.to_s.strip.downcase == self.email

    raise NotAcceptable, "This invitation was sent to #{self.email}. Use that email address to accept it."
  end

  # Adds the user to the household, makes it their current household, and closes the invitation.
  # Already accepted by them, who are still in it (they've opened the link again), there's nothing
  # more to do. Checked under a lock, so it can't be accepted twice at once.
  # Raises Plans::Refused (PLAN_LIMIT) if it'd take them past the households their plan allows
  def accept!(user)
    joined = with_lock do
      next false if accepted_by_id == user.id && household.users.exists?(user.id)

      ensure_acceptable_by!(user.email)
      # Locked too, so joining two households at once can't get past their plan's limit
      user.lock!
      Plans::HouseholdLimit.new(user).check!(household)
      household.users << user unless household.users.exists?(user.id)
      user.update!(household: household)
      update!(accepted_at: Time.current, accepted_by: user)
    end
    HouseholdChannel.changed(household_id, "households") if joined
  end

  def cancel!
    update!(canceled_at: Time.current)
  end

  private

  def generate_token
    @token = SecureRandom.urlsafe_base64(32)
    self.token_digest = self.class.digest(@token)
    self.expires_at ||= EXPIRES_IN.from_now
  end
end
