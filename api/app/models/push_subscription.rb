# A device (browser or installed app) that's allowed push notifications. The endpoint is the
# push service's address for it; p256dh and auth are the keys its messages are encrypted with.
# == Schema Information
#
# Table name: push_subscriptions
#
#  id         :bigint           not null, primary key
#  auth       :string           not null
#  endpoint   :string           not null
#  p256dh     :string           not null
#  user_agent :string
#  created_at :datetime         not null
#  updated_at :datetime         not null
#  user_id    :bigint           not null
#
# Indexes
#
#  index_push_subscriptions_on_endpoint  (endpoint) UNIQUE
#  index_push_subscriptions_on_user_id   (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
class PushSubscription < ApplicationRecord
  # The server sends requests to the endpoint, so only the browsers' own push services are
  # accepted: Chrome/Android, Firefox, Safari/iOS and Edge
  PUSH_SERVICE_HOST = /\A(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|
    (?:[a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\z/x

  # Long enough for a day or so offline; a reminder is stale after that
  TTL = 1.day.to_i

  belongs_to :user

  validates :endpoint, presence: true, length: { maximum: 2048 }
  validates :p256dh, :auth, presence: true, length: { maximum: 200 }
  validates :user_agent, length: { maximum: 500 }
  validate :endpoint_is_a_push_service

  # Sends a payload (as JSON) to the device. Ones the push service says are gone are dropped.
  def deliver(payload)
    WebPush.payload_send(
      message: payload.to_json, endpoint:, p256dh:, auth:,
      vapid: WebPushConfig.vapid, ttl: TTL, urgency: "normal"
    )
  rescue WebPush::ExpiredSubscription, WebPush::InvalidSubscription
    destroy
  rescue WebPush::ResponseError => e
    Rails.error.report(e, handled: true, context: { push_subscription_id: id })
  end

  private

  def endpoint_is_a_push_service
    uri = URI.parse(endpoint.to_s)
    errors.add(:endpoint, "isn't a supported push service") unless uri.scheme == "https" && uri.host&.match?(PUSH_SERVICE_HOST)
  rescue URI::InvalidURIError
    errors.add(:endpoint, "isn't a valid URL")
  end
end
