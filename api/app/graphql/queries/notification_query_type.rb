module Queries
  module NotificationQueryType
    extend ActiveSupport::Concern

    NOTIFICATION_LIMIT = 50

    included do
      authed_field :notifications, [ Types::NotificationType, null: false ], null: false,
        description: "Your newest #{NOTIFICATION_LIMIT} notifications, newest first"
      authed_field :unread_notification_count, Integer, null: false
    end

    def notifications
      current_user.notifications.newest_first.limit(NOTIFICATION_LIMIT)
    end

    def unread_notification_count
      current_user.notifications.unread.count
    end
  end
end
