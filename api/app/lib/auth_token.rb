# Signs and verifies the bearer tokens handed out on login/signup.
# The key is secret_key_base (SECRET_KEY_BASE env var in production).
#
# Each token carries a fingerprint of the user's password (part of its bcrypt salt, which
# changes whenever the password does), so changing the password invalidates every token
# issued before it.
module AuthToken
  ALGORITHM = "HS256"
  LIFETIME = 30.days

  def self.encode(user, expires_at: LIFETIME.from_now)
    JWT.encode({ user: user.id, pwd: fingerprint(user), exp: expires_at.to_i }, secret, ALGORITHM)
  end

  # Returns the token's user, or nil if the token is missing, expired, tampered with,
  # malformed, or was issued before the user's last password change.
  def self.user_for(token)
    payload, = JWT.decode(token, secret, true, algorithm: ALGORITHM, required_claims: [ "exp", "pwd" ])
    user = User.find_by(id: payload["user"]) or return
    user if ActiveSupport::SecurityUtils.secure_compare(payload["pwd"].to_s, fingerprint(user))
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
