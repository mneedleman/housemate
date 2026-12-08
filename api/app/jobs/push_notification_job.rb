# Sends a notification to every device its recipient has turned push on for
class PushNotificationJob < ApplicationJob
  # Deleted before it went out: nothing to send
  discard_on ActiveJob::DeserializationError

  def perform(notification)
    return unless WebPushConfig.enabled?

    payload = notification.push_payload
    notification.user.push_subscriptions.find_each { |subscription| subscription.deliver(payload) }
  end
end
