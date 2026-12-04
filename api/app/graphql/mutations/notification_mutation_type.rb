module Mutations
  module NotificationMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :mark_notification_read, Types::NotificationType, null: false do
        argument :id, GraphQL::Types::ID
        argument :read, GraphQL::Types::Boolean, required: false, default_value: true, description: "false marks it unread again"
      end

      authed_field :mark_all_notifications_read, GraphQL::Types::Boolean, null: false

      authed_field :delete_notification, GraphQL::Types::Boolean, null: false do
        argument :id, GraphQL::Types::ID
      end
    end

    # Only ever your own: scoped through current_user, so other ids are "Not found"
    def mark_notification_read(id:, read:)
      notification = current_user.notifications.find(id)
      # Re-reading keeps the first read time
      notification.update!(read_at: read ? (notification.read_at || Time.current) : nil)
      notification
    end

    def mark_all_notifications_read
      # update_all skips callbacks, so announce it here
      changed = current_user.notifications.unread.update_all(read_at: Time.current, updated_at: Time.current)
      UserChannel.notifications_changed(current_user) if changed.positive?
      true
    end

    def delete_notification(id:)
      current_user.notifications.find(id).destroy!
      true
    end
  end
end
