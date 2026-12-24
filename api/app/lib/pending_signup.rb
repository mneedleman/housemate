# A signup waiting for its email to be confirmed. Nothing is saved until then: the emailed link
# carries the signup itself (email, name, the password's bcrypt digest, the terms they agreed to),
# encrypted, so only this app can read it and nobody can change it. Opening the link creates the
# account. So a bot filling in the signup form leaves no account behind, only an email nobody opens.
#
# The link works once: after that the account exists, and opening it again says so. It expires
# like the old verification links did (2 days).
module PendingSignup
  EXPIRES_IN = 2.days

  # Opened for an email that already has an account
  class AlreadyRegistered < StandardError; end

  module_function

  # The token for the link, from a new, valid, unsaved User
  def token_for(user)
    payload = {
      "email" => user.email, "name" => user.name, "digest" => user.password_digest,
      "terms" => user.terms_accepted_version, "at" => Time.current.iso8601
    }
    encryptor.encrypt_and_sign(payload, purpose: :pending_signup, expires_in: EXPIRES_IN)
  end

  # The account, created now with the email verified (opening the link proves it). nil for a token
  # that isn't one of these, has expired, or has been tampered with. Raises AlreadyRegistered if the
  # email has an account by now, unless it's one never confirmed from before signups waited for
  # their link: opening the link proves the inbox is theirs, so they get it, as a password reset
  # would give it to them.
  def confirm!(token)
    data = encryptor.decrypt_and_verify(token, purpose: :pending_signup) or return
    attributes = {
      name: data["name"], password_digest: data["digest"], email_verified_at: Time.current,
      terms_accepted_version: data["terms"], terms_accepted_at: Time.zone.parse(data["at"])
    }

    User.transaction do
      existing = User.lock.find_by(email: data["email"])
      raise AlreadyRegistered if existing&.email_verified?

      existing ? existing.tap { |user| user.update!(attributes) } : User.create!(email: data["email"], **attributes)
    end
  rescue ActiveRecord::RecordNotUnique
    # Opened twice at once: the other one made the account
    raise AlreadyRegistered
  rescue ActiveSupport::MessageEncryptor::InvalidMessage
    nil
  end

  def encryptor
    key = Rails.application.key_generator.generate_key("pending_signup", ActiveSupport::MessageEncryptor.key_len)
    ActiveSupport::MessageEncryptor.new(key, url_safe: true)
  end
end
