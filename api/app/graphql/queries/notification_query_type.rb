module Queries
  module NotificationQueryType
    extend ActiveSupport::Concern

    NOTIFICATION_LIMIT = 50

    included do
      authed_field :notifications, [ Types::NotificationType, null: false ], null: false,
        description: "Your newest #{NOTIFICATION_LIMIT} notifications, newest first"
      authed_field :unread_notification_count, Integer, null: false
      authed_field :web_push_public_key, String,
        description: "The server's VAPID key, to subscribe a device to push notifications; null when push is off"
    end

    def notifications
      current_user.notifications.newest_first.limit(NOTIFICATION_LIMIT)
    end

    def unread_notification_count
      current_user.notifications.unread.count
    end

    def web_push_public_key
      WebPushConfig.public_key if WebPushConfig.enabled?
    end
  end
end
