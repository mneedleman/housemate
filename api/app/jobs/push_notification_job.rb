# Sends a notification to every device its recipient has turned push on for
class PushNotificationJob < ApplicationJob
  # Deleted before it went out: nothing to send
  discard_on ActiveJob::DeserializationError

  def perform(notification)
    payload = notification.push_payload
    user = notification.user
    # Browsers need this server's VAPID keys; the native app goes through Expo, which needs none
    user.push_subscriptions.find_each { |subscription| subscription.deliver(payload) } if WebPushConfig.enabled?
    NativePushToken.deliver(user.native_push_tokens.to_a, payload)
  end
end
