# Caps verification, password-reset, and "you already have an account" emails per address,
# so signup and "forgot password" can't be used to flood someone's inbox.
# Over the limit, the email is silently skipped: the response stays the same either way.
module AccountEmailThrottle
  LIMIT = 5
  PERIOD = 1.hour

  def self.allow?(email)
    key = "account-emails:#{OpenSSL::Digest::SHA256.hexdigest(email.to_s.strip.downcase)}"
    Rails.cache.increment(key, 1, expires_in: PERIOD).to_i <= LIMIT
  end
end
