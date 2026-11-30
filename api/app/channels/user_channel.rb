# Messages for one signed-in user, wherever they have the app open. For now that's only being
# removed from a household, so their browser can say so and stop showing it.
class UserChannel < ApplicationCable::Channel
  def self.removed_from(user, household)
    payload = { removedFrom: { id: household.id.to_s, name: household.name } }
    ActiveRecord.after_all_transactions_commit { broadcast_to(user, payload) }
  end

  def subscribed
    stream_for current_user
  end
end
