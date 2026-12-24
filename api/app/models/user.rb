require "bcrypt"
# == Schema Information
#
# Table name: users
#
#  id                            :bigint           not null, primary key
#  admin_sign_in_count           :integer          default(0), not null
#  admin_signed_in_at            :datetime
#  auth_version                  :integer          default(0), not null
#  child                         :boolean          default(FALSE), not null
#  dynamic_item_colors           :boolean          default(FALSE), not null
#  email                         :string
#  email_verified_at             :datetime
#  last_seen_at                  :datetime
#  name                          :string
#  notification_hour             :integer          default(9), not null
#  notify_overdue_1_day          :boolean          default(TRUE), not null
#  notify_overdue_5_days         :boolean          default(TRUE), not null
#  password_digest               :string
#  reminders_prompt_dismissed_at :datetime
#  suggestions_enabled           :boolean          default(TRUE), not null
#  system_admin                  :boolean          default(FALSE), not null
#  terms_accepted_at             :datetime
#  terms_accepted_version        :string
#  time_zone                     :string
#  time_zone_manual              :boolean          default(FALSE), not null
#  tokens                        :json
#  created_at                    :datetime         not null
#  updated_at                    :datetime         not null
#  household_id                  :bigint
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
  # Feature flags can be turned on for particular people (Features)
  include Flipper::Identifier
  # Kids (child) are profiles without an account: no email or password, so they can't sign in.
  # Grown-ups in their households give them tasks, and they tick them off on a parent's device.
  # They're household members like anyone else otherwise (tasks, turns, history and stats).
  #
  # Validations as has_secure_password's own (a password on create, at most 72 bytes, bcrypt's
  # limit), but only for grown-ups
  has_secure_password validations: false
  # A digest alone will do: a signup's link carries the digest of the password checked when they
  # signed up, never the password (PendingSignup)
  validates :password, presence: true, on: :create, unless: -> { child? || password_digest.present? }
  validates :password, length: { minimum: 8, maximum: ActiveModel::SecurePassword::MAX_PASSWORD_LENGTH_ALLOWED },
    allow_nil: true
  validates :password, confirmation: true, allow_nil: true

  # Stored and looked up lowercased, so "Me@Example.com" and "me@example.com" are one account
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, uniqueness: true, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP },
    unless: :child?
  validate { errors.add(:email, "isn't for kids: they don't sign in") if child? && (email.present? || password_digest.present?) }
  normalizes :name, with: ->(name) { name.strip }
  validates :name, length: { maximum: 100 }
  validates :name, presence: true, if: :child?

  scope :adults, -> { where(child: false) }
  scope :kids, -> { where(child: true) }

  # Accounts never confirmed are deleted after this. Signups no longer make any (PendingSignup), so
  # these are left from before, mostly bots'.
  UNCONFIRMED_KEEP_FOR = 30.days
  # Never confirmed, made over UNCONFIRMED_KEEP_FOR ago, and with nothing to lose: in no household
  # and owning none, on no task (made, assigned or done) or leftover, nobody's parent, no plan.
  # Without a confirmed email they can't have signed in, so this is belt and braces.
  scope :abandoned_unconfirmed, ->(now = Time.current) {
    adults.where(email_verified_at: nil).where(created_at: ...(now - UNCONFIRMED_KEEP_FOR))
      .where("NOT EXISTS (SELECT 1 FROM households_users m WHERE m.user_id = users.id)")
      .where("NOT EXISTS (SELECT 1 FROM households h WHERE h.owner_id = users.id)")
      .where("NOT EXISTS (SELECT 1 FROM timeline_items t WHERE t.user_id = users.id OR users.id = ANY(t.assignee_ids))")
      .where("NOT EXISTS (SELECT 1 FROM timeline_item_instances i WHERE i.user_id = users.id OR users.id = ANY(i.assignee_ids))")
      .where("NOT EXISTS (SELECT 1 FROM leftovers l WHERE l.user_id = users.id)")
      .where("NOT EXISTS (SELECT 1 FROM guardianships g WHERE g.guardian_id = users.id)")
      .where("NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.owner_type = 'User' AND e.owner_id = users.id)")
  }

  # Deletes abandoned_unconfirmed accounts. Returns how many were deleted.
  def self.purge_abandoned_unconfirmed!(now: Time.current)
    abandoned_unconfirmed(now).find_each.count(&:destroy!)
  end

  # A kid's care info, and the grown-ups responsible for them
  has_one :child_profile, dependent: nil
  has_many :guardianships_as_child, class_name: "Guardianship", foreign_key: :child_id, inverse_of: :child, dependent: nil
  has_many :guardians, through: :guardianships_as_child
  # A grown-up's kids
  has_many :guardianships, foreign_key: :guardian_id, inverse_of: :guardian, dependent: nil
  has_many :children, through: :guardianships
  # When reminders and overdue notices arrive: this hour of the day, in their own time zone
  validates :notification_hour, inclusion: { in: 0..23 }
  # IANA names, as browsers report them (Intl.DateTimeFormat().resolvedOptions().timeZone)
  validates :time_zone, inclusion: { in: ->(_) { TZInfo::Timezone.all_identifiers }, message: "isn't a time zone we know" },
    allow_nil: true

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
  # Plans or add-ons of their own (Plans), on top of their households'. Left in place when their
  # account is deleted, as a record of what was paid for (Entitlement).
  has_many :entitlements, as: :owner, dependent: nil
  has_many :household_memberships
  belongs_to :household, optional: true
  # What someone added stays with the household after their account is deleted
  # (Recovery bins included, so nothing deleted is left pointing at them)
  has_many :timeline_items, -> { with_deleted }, dependent: :nullify
  has_many :leftovers, -> { with_deleted }, dependent: :nullify
  # Taken off whatever they're assigned (recovery bins included), leaving anyone else on it, and
  # out of tasks' history. The database clears them as whoever did each thing (user_id).
  before_destroy do
    TimelineItem.with_deleted.assigned_to(self).update_all([ "assignee_ids = array_remove(assignee_ids, ?)", id ])
    TimelineItemInstance.where("assignee_ids @> ARRAY[?]::integer[]", id)
      .update_all([ "assignee_ids = array_remove(assignee_ids, ?)", id ])
  end
  # What they did to tasks stays in the tasks' history, without them
  has_many :timeline_item_instances, dependent: nil
  # Suggestions are only ever for them
  has_many :suggestions, dependent: :delete_all
  # Their own go with them; ones about them stay with whoever received them
  has_many :notifications, dependent: :delete_all
  has_many :caused_notifications, class_name: "Notification", foreign_key: :actor_id,
    inverse_of: :actor, dependent: :nullify
  # Devices that get push notifications; reminders already sent, so none goes out twice
  has_many :push_subscriptions, dependent: :delete_all
  has_many :native_push_tokens, dependent: :delete_all
  has_many :task_reminders, dependent: :delete_all
  # Tasks they've asked not to be reminded about
  has_many :task_reminder_mutes, dependent: :delete_all
  has_many :owned_households, class_name: "Household", foreign_key: :owner_id, inverse_of: :owner
  # Invitations they sent stop working; ones they accepted keep their record without them
  has_many :sent_invitations, class_name: "Invitation", foreign_key: :inviter_id, inverse_of: :inviter, dependent: :destroy
  has_many :accepted_invitations, class_name: "Invitation", foreign_key: :accepted_by_id, inverse_of: :accepted_by,
    dependent: :nullify

  class OwnerNeeded < StandardError; end

  alias current_household household

  # A password change also drops live-update connections, which would otherwise outlive the
  # revoked tokens. Devices still signed in reconnect on their own with their new token.
  after_update_commit :disconnect_live_updates, if: :saved_change_to_password_digest?
  after_destroy_commit :disconnect_live_updates

  # Turned off, suggestions waiting for an answer are taken back
  after_update_commit :withdraw_suggestions, if: -> { saved_change_to_suggestions_enabled?(to: false) }

  # Housemates see the new name in their member lists and on the tasks they're assigned
  after_update_commit :announce_name_change, if: :saved_change_to_name?

  def email_verified?
    email_verified_at.present?
  end

  # How often last_seen_at is brought up to date: it only needs to be roughly right
  SEEN_EVERY = 1.hour

  # Notes that they're using the app now. Returns when they were last here before, if it's been
  # long enough to note again; nil otherwise. A plain column write: no callbacks or broadcasts.
  def seen!(now: Time.current)
    return if last_seen_at && last_seen_at > now - SEEN_EVERY

    before = last_seen_at
    update_column(:last_seen_at, now)
    before
  end

  def verify_email!
    update!(email_verified_at: Time.current) unless email_verified?
  end

  # Revokes every auth token issued so far (see AuthToken)
  def revoke_sessions!
    increment!(:auth_version) # skips callbacks, so disconnect here
    disconnect_live_updates
  end

  # Signing up means agreeing to the current terms (both sign-up forms say so)
  def self.terms_accepted_now
    { terms_accepted_version: Legal::TERMS_VERSION, terms_accepted_at: Time.current }
  end

  # Whether they've agreed to the current terms of service and privacy policy. Accounts made
  # before there were any, and anyone who agreed to an older version, are asked in the app.
  def terms_accepted?
    terms_accepted_version == Legal::TERMS_VERSION
  end

  def accept_terms!
    update!(**self.class.terms_accepted_now)
  end

  # Tasks and leftovers are shared: anyone in a household can see, edit, complete or delete them.
  # The exception is private tasks, which only whoever added them sees.
  # Shared ones, and their own private ones
  def household_timeline_items
    TimelineItem.where(household_id: households.select(:id)).visible_to(self)
  end

  # Tasks they're to hear about: their own, their kids', and ones nobody's been given, in
  # households they haven't muted, leaving out any they've asked not to be reminded about
  def remindable_timeline_items
    household_timeline_items
      .merge(TimelineItem.unassigned.or(TimelineItem.assigned_to_any([ id, *children.ids ])))
      .where.not(household_id: household_memberships.where(reminders_muted: true).select(:household_id))
      .where.not(id: task_reminder_mutes.select(:timeline_item_id))
  end

  def reminders_muted_for?(item) = task_reminder_mutes.exists?(timeline_item: item)

  # Turns their reminders and overdue notices about one task off (muted) or back on
  def mute_reminders_for!(item, muted: true)
    if muted
      TaskReminderMute.insert_all([ { user_id: id, timeline_item_id: item.id, created_at: Time.current } ],
        unique_by: [ :user_id, :timeline_item_id ])
    else
      task_reminder_mutes.where(timeline_item: item).delete_all
    end
  end

  # Their time zone for reminders; UTC until the app has reported one
  def reminder_time_zone
    (time_zone && ActiveSupport::TimeZone[time_zone]) || ActiveSupport::TimeZone["UTC"]
  end

  def household_leftovers
    Leftover.where(household_id: households.select(:id))
  end

  # Pets and care trips are shared the same way
  def household_pets
    Pet.where(household_id: households.select(:id))
  end

  def household_care_trips
    CareTrip.where(household_id: households.select(:id))
  end

  # Deletes the account. Households they own with other members go to the member chosen in
  # new_owners ({ household_id => user_id }); households where they're the only grown-up are
  # deleted with their tasks and leftovers (and kids there who have no other household). Kids
  # they're the only parent of go with them. Returns the ids of the households they stay in,
  # less themselves, so those can be told their members changed.
  def destroy_account!(new_owners: {})
    new_owners = new_owners.to_h { |household_id, user_id| [ household_id.to_s, user_id.to_s ] }

    transaction do
      orphans = children.where.not(id: Guardianship.where.not(guardian_id: id).select(:child_id)).to_a
      remaining = households.includes(:users).filter_map do |household|
        others = household.users.reject { |member| member.id == id || member.child? }
        if others.empty?
          household.destroy!
          next
        end

        if household.owned_by?(self)
          new_owner = others.find { |member| member.id.to_s == new_owners[household.id.to_s] } or
            raise OwnerNeeded, "Choose a new owner for #{household.name}"
          household.update!(owner: new_owner)
        end
        household.id
      end

      # Tasks they took turns at pass to whoever's next in the households they're leaving behind
      Rotation.with_member(self).find_each { |rotation| rotation.remove_member!(self) }
      # Nobody else can see them, so they don't outlive the account
      timeline_items.where(private: true).find_each(&:really_destroy!)
      destroy!
      orphans.each { |kid| kid.reload.destroy_child! }
      remaining
    end
  end

  # Deletes a kid: out of every rotation first (each turn of theirs passes to whoever's next) and off
  # every task, keeping what they did in tasks' history, without them
  def destroy_child!
    raise ArgumentError, "Only kids are deleted this way" unless child?

    transaction do
      Rotation.with_member(self).find_each { |rotation| rotation.remove_member!(self) }
      household_ids = households.ids
      TimelineItem.with_deleted.where(household_id: household_ids).assigned_to(self).find_each { |item| item.unassign!(self) }
      child_profile&.destroy!
      destroy!
      household_ids.each do |household_id|
        HouseholdChannel.changed(household_id, "households")
        HouseholdChannel.changed(household_id, "children")
      end
    end
  end

  # Takes a kid out of one household; one in no household after that is deleted
  def leave_household_as_child!(household)
    transaction do
      household.users.delete(self)
      reload.households.none? ? destroy_child! : HouseholdChannel.changed(household.id, "children")
    end
  end

  # Whether they're one of the kid's parents
  def guardian_of?(kid) = guardianships.exists?(child_id: kid.id)

  # Whether they're a member of a household this kid is in, so they can see the kid
  def shares_household_with?(kid) = HouseholdMembership.where(user_id: id, household_id: kid.households.select(:id)).exists?

  # Whether any of their devices gets push notifications: a browser (Web Push) or the native app
  def push_enabled? = push_subscriptions.exists? || native_push_tokens.exists?

  private

  def withdraw_suggestions
    suggestions.pending.find_each(&:expire!)
  end

  def disconnect_live_updates
    ActionCable.server.remote_connections.where(current_user: self).disconnect
  end

  def announce_name_change
    households.ids.each do |household_id|
      HouseholdChannel.changed(household_id, "households")
      HouseholdChannel.changed(household_id, "timelineItems")
    end
  end
end
