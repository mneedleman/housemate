# A short code one of a kid's parents gives another grown-up (usually the kid's other parent, in
# their own household) to add the kid to that household and become one of their parents too. Only
# a digest of the code is stored. It works once, for a few days.
class ChildLink < ApplicationRecord
  EXPIRES_IN = 3.days
  # No 0/O or 1/I/L, so it can be read out or typed without mixups
  ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789".chars.freeze
  LENGTH = 8

  belongs_to :child, class_name: "User"
  belongs_to :created_by, class_name: "User"
  belongs_to :used_by, class_name: "User", optional: true

  # The plain code, only on the instance that made it
  attr_reader :code

  before_validation :generate_code, on: :create

  class Unusable < StandardError; end

  def self.digest(code) = OpenSSL::Digest::SHA256.hexdigest(normalize(code))

  # Upper case, without the spaces or dashes people may type
  def self.normalize(code) = code.to_s.upcase.gsub(/[^A-Z0-9]/, "")

  def self.find_by_code(code)
    return if normalize(code).length != LENGTH

    find_by(code_digest: digest(code))
  end

  def usable? = used_at.nil? && expires_at > Time.current

  # Adds the kid to the household and makes `user` one of their parents. Checked under a lock, so
  # it can't be used twice at once.
  def use!(user, household)
    parents = with_lock do
      raise Unusable, "That code has already been used. Ask for a new one." if used_at
      raise Unusable, "That code has expired. Ask for a new one." unless usable?
      raise Unusable, "Kids can't do that" if user.child?

      # Told afterwards: who's a parent already, apart from whoever's using it
      before = child.guardians.where.not(id: user.id).to_a
      household.users << child unless household.users.exists?(child.id)
      Guardianship.find_or_create_by!(child:, guardian: user)
      update!(used_at: Time.current, used_by: user)
      before
    end
    parents.each { |parent| Notification.child_joined!(user: parent, child:, by: user, household:) }
    HouseholdChannel.changed(household.id, "households")
    HouseholdChannel.changed(household.id, "children")
  end

  private

  def generate_code
    @code = Array.new(LENGTH) { ALPHABET[SecureRandom.random_number(ALPHABET.size)] }.join
    self.code_digest = self.class.digest(@code)
    self.expires_at ||= EXPIRES_IN.from_now
  end
end
