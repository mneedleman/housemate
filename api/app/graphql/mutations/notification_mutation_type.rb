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

      authed_field :send_test_notification, GraphQL::Types::Boolean, null: false,
        description: "Sends you a notification, in the app and to every device with push on, to check they arrive"

      authed_field :unsubscribe_from_push, GraphQL::Types::Boolean, null: false,
        description: "Stops push notifications to this device" do
        argument :endpoint, String
      end

      authed_field :register_native_push_token, GraphQL::Types::Boolean, null: false,
        description: "Sends your notifications to this phone, in the native app. The token is its Expo push token." do
        argument :token, String
        argument :platform, String, description: "ios or android"
      end

      authed_field :unregister_native_push_token, GraphQL::Types::Boolean, null: false,
        description: "Stops push notifications to this phone (on logging out, or turning them off)" do
        argument :token, String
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

    TEST_NOTIFICATION_INTERVAL = 10.seconds

    # Spaced out, so a stuck button can't flood their devices
    def send_test_notification
      if current_user.notifications.where(kind: "test", created_at: TEST_NOTIFICATION_INTERVAL.ago..).exists?
        raise GraphQL::ExecutionError, "You just sent one. Wait a few seconds and try again."
      end

      current_user.notifications.create!(kind: "test")
      true
    end

    def unsubscribe_from_push(endpoint:)
      current_user.push_subscriptions.where(endpoint:).delete_all
      true
    end

    # Like a browser's subscription, a phone belongs to whoever registered it last
    def register_native_push_token(token:, platform:)
      record = NativePushToken.find_or_initialize_by(token:)
      record.update!(user: current_user, platform:)
      true
    rescue ActiveRecord::RecordInvalid => e
      raise GraphQL::ExecutionError, e.record.errors.full_messages.to_sentence
    rescue ActiveRecord::RecordNotUnique
      retry
    end

    def unregister_native_push_token(token:)
      current_user.native_push_tokens.where(token:).delete_all
      true
    end
  end
end
