# Messages for one signed-in user, wherever they have the app open: being removed from a
# household, so their browser can say so and stop showing it, and changes to their notifications.
class UserChannel < ApplicationCable::Channel
  def self.removed_from(user, household)
    payload = { removedFrom: { id: household.id.to_s, name: household.name } }
    ActiveRecord.after_all_transactions_commit { broadcast_to(user, payload) }
  end

  # Names what to refetch, like HouseholdChannel; the notifications come through GraphQL
  def self.notifications_changed(user)
    ActiveRecord.after_all_transactions_commit { broadcast_to(user, { changed: "notifications" }) }
  end

  def subscribed
    stream_for current_user
  end
end
