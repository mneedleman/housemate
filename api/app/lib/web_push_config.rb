# VAPID keys identify this server to the browsers' push services. Without them push is off:
# notifications still show in the app, and the client doesn't offer to turn push on.
# Generate a pair with `bin/rails web_push:generate_keys`.
module WebPushConfig
  def self.enabled? = public_key.present? && ENV["VAPID_PRIVATE_KEY"].present?

  def self.public_key = ENV["VAPID_PUBLIC_KEY"]

  def self.vapid
    {
      # Push services contact this if the server misbehaves: a mailto: or https: URL
      subject: ENV["VAPID_SUBJECT"].presence || ENV.fetch("APP_URL", "https://localhost"),
      public_key:,
      private_key: ENV["VAPID_PRIVATE_KEY"]
    }
  end
end
