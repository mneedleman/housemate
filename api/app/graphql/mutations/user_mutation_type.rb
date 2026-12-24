module Mutations
  module UserMutationType
    extend ActiveSupport::Concern

    included do
      field :signup, GraphQL::Types::JSON, null: true,
        description: "From an invitation link, creates the account and returns { token }. Otherwise returns " \
          "{ verificationSent: true } and emails a confirmation link, whether or not the email already has an account. " \
          "The account is only created when that link is opened (verifyEmail)." do
        argument :email, String, required: true
        argument :password, String, required: true
        argument :name, String
        argument :invitation_token, String, required: false,
          description: "From an invitation link: joins that household. The email must match the invitation."
        argument :bot_check_token, String, required: false,
          description: "The Cloudflare Turnstile token (BotCheck). Needed without an invitation, when the bot check is on; " \
            "refused with code BOT_CHECK_FAILED otherwise."
      end

      field :login, GraphQL::Types::JSON, null: true do
        argument :email, String, required: true
        argument :password, String, required: true
      end

      field :verify_email, GraphQL::Types::JSON, null: true,
        description: "Opens the emailed link: creates the account from a signup's link (or confirms the email of an " \
          "account made before signups waited for their link) and returns { token }." do
        argument :token, String, required: true
      end

      field :request_password_reset, GraphQL::Types::Boolean, null: false,
        description: "Emails a reset link if the address has an account. Always returns true, so it doesn't reveal which do." do
        argument :email, String, required: true
        argument :bot_check_token, String, required: false,
          description: "The Cloudflare Turnstile token (BotCheck). Needed when the bot check is on."
      end

      field :reset_password, GraphQL::Types::JSON, null: true,
        description: "Sets a new password from an emailed link, signs out every session, and returns { token }." do
        argument :token, String, required: true
        argument :new_password, String, required: true
      end

      authed_field :change_password, GraphQL::Types::JSON, null: true,
        description: "Signs out every other session and returns a new token for this one." do
        argument :current_password, String, required: true
        argument :new_password, String, required: true
      end

      authed_field :accept_terms, Types::UserType, null: false,
        description: "Records that you agree to the current terms of service and privacy policy (see termsAccepted)."

      authed_field :sign_out_other_sessions, GraphQL::Types::JSON, null: true,
        description: "Revokes every session, then returns a new token for this one."

      authed_field :delete_account, GraphQL::Types::Boolean, null: false,
        description: "Permanently deletes the signed-in account. Each household it owns with other members needs a " \
          "new owner in new_owners; households where it's the only member are deleted with their tasks and leftovers." do
        argument :password, String, required: true
        argument :new_owners, [ Types::NewOwnerInput ], required: false, default_value: []
      end

      authed_field :update_settings, Types::UserType, null: true,
        description: "Updates the signed-in user's name and preferences. Omitted arguments are left unchanged." do
        argument :name, String, required: false, description: "What housemates see them as. Can't be blank."
        argument :dynamic_item_colors, GraphQL::Types::Boolean, required: false
        argument :notification_hour, Integer, required: false
        argument :time_zone, String, required: false,
          description: "IANA time zone. Set with timeZoneManual: true when chosen by hand, false to follow the device again."
        argument :time_zone_manual, GraphQL::Types::Boolean, required: false
        argument :device_time_zone, String, required: false,
          description: "The time zone of the device the app is open on: applied unless they've chosen one by hand"
        argument :notify_overdue_1_day, GraphQL::Types::Boolean, required: false
        argument :notify_overdue_5_days, GraphQL::Types::Boolean, required: false
        argument :suggestions_enabled, GraphQL::Types::Boolean, required: false,
          description: "Offer suggestions when a task or a setting doesn't seem to fit. Turning them off takes back any waiting."
        argument :dismiss_reminders_prompt, GraphQL::Types::Boolean, required: false,
          description: "Hides the timeline card offering to turn on reminders, for good. Only true does anything."
      end
    end

    def update_settings(device_time_zone: nil, dismiss_reminders_prompt: nil, **settings)
      settings = settings.compact
      # Keeps the first dismissal's time
      if dismiss_reminders_prompt && !current_user.reminders_prompt_dismissed_at
        settings[:reminders_prompt_dismissed_at] = Time.current
      end
      # Only here: accounts made without a name can still change their other settings
      raise GraphQL::ExecutionError, "Enter your name" if settings.key?(:name) && settings[:name].blank?
      # Checked here, not by the client, so a device can't undo a choice made on another one
      if device_time_zone && !settings.key?(:time_zone) && !current_user.time_zone_manual?
        settings[:time_zone] = device_time_zone
      end
      current_user.update!(settings)
      current_user
    rescue ActiveRecord::RecordInvalid => e
      raise GraphQL::ExecutionError, e.record.errors.full_messages.to_sentence
    end

    # Wrong current passwords count toward the same per-IP limit as failed logins, so a
    # stolen session can't be used to guess the password.
    def change_password(current_password:, new_password:)
      AuthThrottle.check!(context[:ip])
      unless current_user.authenticate(current_password)
        AuthThrottle.record!(context[:ip])
        raise GraphQL::ExecutionError, "Your current password is incorrect"
      end
      raise GraphQL::ExecutionError, "Choose a password different from your current one" if current_password == new_password

      current_user.update!(password: new_password)
      create_auth_token(current_user)
    end

    # The password is checked like change_password's, so a stolen session can't delete the account
    def delete_account(password:, new_owners:)
      AuthThrottle.check!(context[:ip])
      unless current_user.authenticate(password)
        AuthThrottle.record!(context[:ip])
        raise GraphQL::ExecutionError, "Your password is incorrect"
      end

      remaining = current_user.destroy_account!(new_owners: new_owners.to_h { |o| [ o.household_id, o.user_id ] })
      remaining.each { |household_id| HouseholdChannel.changed(household_id, "households") }
      true
    rescue User::OwnerNeeded => e
      raise GraphQL::ExecutionError, e.message
    end

    def accept_terms
      current_user.accept_terms!
      current_user
    end

    def sign_out_other_sessions
      current_user.revoke_sessions!
      create_auth_token(current_user)
    end

    # An invitation link already proves it's a person someone invited, so only signups without one
    # need the bot check
    def signup(email:, password:, name:, invitation_token: nil, bot_check_token: nil)
      AuthThrottle.check!(context[:ip])
      AuthThrottle.record!(context[:ip])
      return signup_from_invitation(email:, password:, name:, invitation_token:) if invitation_token

      BotCheck.verify!(bot_check_token, ip: context[:ip], action: "signup")
      signup_with_verification(email:, password:, name:)
    end

    # Unknown email and wrong password both return nil, and authenticate_by takes the same
    # time either way, so the response doesn't reveal which emails have accounts.
    def login(email:, password:)
      AuthThrottle.check!(context[:ip], email:)
      unless (user = User.authenticate_by(email:, password:))
        AuthThrottle.record!(context[:ip], email:)
        return
      end

      # Only someone who knows the password sees this, so it reveals nothing new
      unless user.email_verified?
        send_account_email(user, :verify_email)
        raise GraphQL::ExecutionError, "Confirm your email first. We've sent a new link to #{user.email}."
      end

      sign_in(user)
    end

    # A signup's link (PendingSignup) creates the account. The other kind, for an account made before
    # signups waited for their link, is still sent when one of those logs in unconfirmed.
    def verify_email(token:)
      user = User.find_by_token_for(:email_verification, token)&.tap(&:verify_email!) || PendingSignup.confirm!(token) or
        raise GraphQL::ExecutionError, "This link is invalid or has expired. Sign up again to get a new one."

      sign_in(user)
    rescue PendingSignup::AlreadyRegistered
      raise GraphQL::ExecutionError, "This email already has an account, so this link has been used. Log in instead."
    end

    def request_password_reset(email:, bot_check_token: nil)
      AuthThrottle.check!(context[:ip])
      AuthThrottle.record!(context[:ip])
      BotCheck.verify!(bot_check_token, ip: context[:ip], action: "password_reset")

      if (user = User.find_by(email: email.strip.downcase))
        send_account_email(user, :reset_password)
      end
      true
    end

    # Opening the emailed link proves the address, so this also verifies it
    def reset_password(token:, new_password:)
      user = User.find_by_token_for(:password_reset, token) or
        raise GraphQL::ExecutionError, "This reset link is invalid or has expired. Request a new one."

      user.update!(password: new_password, email_verified_at: user.email_verified_at || Time.current)
      AuthThrottle.clear_email!(user.email)
      sign_in(user)
    end

    private

    # The emailed invitation link proves the address, so the account is verified and signed in now.
    def signup_from_invitation(email:, password:, name:, invitation_token:)
      invitation = Invitation.find_by_token(invitation_token) or raise GraphQL::ExecutionError, "This invitation link isn't valid"
      invitation.ensure_acceptable_by!(email)

      user = User.transaction do
        User.create!(email:, password:, name:, email_verified_at: Time.current, **User.terms_accepted_now).tap { |created| invitation.accept!(created) }
      end
      create_auth_token(user)
    rescue Invitation::NotAcceptable => e
      raise GraphQL::ExecutionError, e.message
    end

    # Responds the same whether or not the email has an account: a new account gets a
    # confirmation link, an existing one gets a "you already have an account" email.
    # Other validation errors (e.g. a short password) are still shown, for both.
    #
    # Nothing is saved: the link carries the signup, and opening it creates the account
    # (PendingSignup). An account left unconfirmed from before then counts as not taken: whoever
    # opens a link for the address gets it.
    def signup_with_verification(email:, password:, name:)
      user = User.new(email:, password:, name:, **User.terms_accepted_now)
      user.validate
      user.errors.delete(:email, :taken)
      raise GraphQL::ExecutionError, user.errors.full_messages.to_sentence if user.errors.any?

      existing = User.find_by(email: user.email)
      if existing&.email_verified?
        send_account_email(existing, :signup_attempt)
      elsif AccountEmailThrottle.allow?(user.email)
        AccountMailer.with(email: user.email, token: PendingSignup.token_for(user)).verify_email.deliver_later
      end
      { verificationSent: true }
    end

    def send_account_email(user, email)
      return unless user && AccountEmailThrottle.allow?(user.email)

      AccountMailer.with(user:).public_send(email).deliver_later
    end

    def sign_in(user)
      # No household selected yet: default to the first one they belong to
      if user.household_id.blank? && (household_id = user.households.pick(:id))
        user.update_column(:household_id, household_id)
      end
      create_auth_token(user)
    end

    def create_auth_token(user)
      { token: AuthToken.encode(user) }
    end
  end
end
