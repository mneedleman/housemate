# Signs and verifies the bearer tokens handed out on login/signup.
# The key is secret_key_base (SECRET_KEY_BASE env var in production).
#
# Each token carries a fingerprint of the user's password (part of its bcrypt salt, which
# changes whenever the password does) and the user's auth_version (bumped by "sign out other
# devices"). Changing either invalidates every token issued before it.
module AuthToken
  ALGORITHM = "HS256"
  LIFETIME = 14.days

  def self.encode(user, expires_at: LIFETIME.from_now)
    JWT.encode({ user: user.id, pwd: fingerprint(user), ver: user.auth_version, exp: expires_at.to_i }, secret, ALGORITHM)
  end

  # Returns the token's user, or nil if the token is missing, expired, tampered with,
  # malformed, or was issued before the user's last password change or session revocation.
  def self.user_for(token)
    payload, = JWT.decode(token, secret, true, algorithm: ALGORITHM, required_claims: [ "exp", "pwd" ])
    user = User.find_by(id: payload["user"]) or return
    return unless ActiveSupport::SecurityUtils.secure_compare(payload["pwd"].to_s, fingerprint(user))
    # Tokens from before auth_version existed have no "ver"; they count as version 0
    user if payload.fetch("ver", 0) == user.auth_version
  rescue JWT::DecodeError
    nil
  end

  def self.fingerprint(user)
    user.password_salt.last(10)
  end

  def self.secret
    Rails.application.secret_key_base
  end
end
