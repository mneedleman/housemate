# Limits failed logins, signups, and password-reset requests to slow down password guessing
# and mass signups. Counted per client IP, and failed logins also per email address, so
# guessing one account's password from many IPs is limited too.
# Successful logins don't count, so a household sharing one IP doesn't lock itself out.
# The per-email count applies whether or not the account exists, so hitting it reveals nothing,
# and a password reset clears it (someone locking a person out can't keep them out).
# Counts live in Rails.cache (in-memory in production; fine for a single server).
module AuthThrottle
  LIMIT = 10
  PERIOD = 15.minutes

  EMAIL_LIMIT = 20
  EMAIL_PERIOD = 1.hour

  class Exceeded < GraphQL::ExecutionError
    def initialize
      super("Too many attempts. Try again in a few minutes.")
    end
  end

  def self.check!(ip, email: nil)
    raise Exceeded if Rails.cache.read(ip_key(ip)).to_i >= LIMIT
    raise Exceeded if email && Rails.cache.read(email_key(email)).to_i >= EMAIL_LIMIT
  end

  def self.record!(ip, email: nil)
    Rails.cache.increment(ip_key(ip), 1, expires_in: PERIOD)
    Rails.cache.increment(email_key(email), 1, expires_in: EMAIL_PERIOD) if email
  end

  def self.clear_email!(email)
    Rails.cache.delete(email_key(email))
  end

  def self.ip_key(ip)
    "auth-attempts:#{ip}"
  end

  # Hashed so cache keys don't hold email addresses
  def self.email_key(email)
    "auth-attempts:email:#{OpenSSL::Digest::SHA256.hexdigest(email.to_s.strip.downcase)}"
  end
end
