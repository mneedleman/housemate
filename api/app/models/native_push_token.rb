# A phone running the native app (mobile/) that's allowed push notifications. The token is its
# Expo push token: Expo's push service passes messages on to Apple's or Google's.
# == Schema Information
#
# Table name: native_push_tokens
#
#  id         :bigint           not null, primary key
#  platform   :string           not null
#  token      :string           not null
#  created_at :datetime         not null
#  updated_at :datetime         not null
#  user_id    :bigint           not null
#
# Indexes
#
#  index_native_push_tokens_on_token    (token) UNIQUE
#  index_native_push_tokens_on_user_id  (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
class NativePushToken < ApplicationRecord
  PLATFORMS = %w[ios android].freeze
  # "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"; only Expo's tokens are accepted, so a message can't
  # be sent anywhere else
  FORMAT = /\AExp(?:onent|o)PushToken\[[A-Za-z0-9_\-]+\]\z/

  belongs_to :user

  validates :token, presence: true, length: { maximum: 200 }, format: { with: FORMAT, message: "isn't an Expo push token" }
  validates :platform, inclusion: { in: PLATFORMS }

  # Sends a notification's payload (Notification#push_payload) to each phone. Ones Expo says the
  # app is gone from (uninstalled, or push turned off in Settings) are dropped.
  def self.deliver(tokens, payload)
    tokens.each_slice(ExpoPush::BATCH_SIZE) do |batch|
      gone = ExpoPush.send_messages(batch.map { |token| message(token.token, payload) })
      where(token: gone).delete_all if gone.any?
    end
  end

  def self.message(to, payload)
    {
      to:, title: payload[:title], body: payload[:body], sound: "default",
      # Tapping it opens this page in the app; the tag replaces an older copy of the same one
      data: { url: payload[:url] }, collapseId: payload[:tag],
      ttl: PushSubscription::TTL
    }
  end
end
