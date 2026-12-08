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

      authed_field :subscribe_to_push, GraphQL::Types::Boolean, null: false,
        description: "Sends this device your notifications as push notifications. The arguments come from its PushSubscription." do
        argument :endpoint, String
        argument :p256dh, String
        argument :auth, String
        argument :user_agent, String, required: false
      end

      authed_field :unsubscribe_from_push, GraphQL::Types::Boolean, null: false,
        description: "Stops push notifications to this device" do
        argument :endpoint, String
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

    # A device belongs to whoever subscribed it last: signing in as someone else there moves it
    def subscribe_to_push(endpoint:, p256dh:, auth:, user_agent: nil)
      subscription = PushSubscription.find_or_initialize_by(endpoint:)
      subscription.update!(user: current_user, p256dh:, auth:, user_agent: user_agent&.first(500))
      true
    rescue ActiveRecord::RecordInvalid => e
      raise GraphQL::ExecutionError, e.record.errors.full_messages.to_sentence
    rescue ActiveRecord::RecordNotUnique
      retry
    end

    def unsubscribe_from_push(endpoint:)
      current_user.push_subscriptions.where(endpoint:).delete_all
      true
    end
  end
end
