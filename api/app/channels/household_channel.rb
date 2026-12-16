# Tells everyone viewing a household that its tasks, leftovers or members changed, so their
# browsers refetch. Messages only name what changed ({ changed: "timelineItems" }); the data
# itself still comes through GraphQL, with its usual permission checks.
class HouseholdChannel < ApplicationCable::Channel
  def self.stream_name(household_id) = "household:#{household_id}"

  # Sent once the surrounding transaction commits (straight away outside one), so nobody
  # refetches before the change is visible, or hears about one that was rolled back
  def self.changed(household_id, what)
    ActiveRecord.after_all_transactions_commit do
      ActionCable.server.broadcast(stream_name(household_id), { changed: what })
    end
  end

  def subscribed
    household = current_user.households.find_by(id: params[:household_id]) or return reject

    stream_from self.class.stream_name(household.id), ->(message) { relay(household.id, message) },
      coder: ActiveSupport::JSON
  end

  private

  # Membership is checked again for every message, not only on subscribing: someone removed from
  # the household (or who left it, or whose household was deleted) could otherwise keep an open
  # connection and go on hearing when the household does things. Their own app stops listening by
  # itself (useLiveUpdates); this covers a client that doesn't. Private, so clients can't call it as
  # an action.
  def relay(household_id, message)
    if current_user.households.exists?(household_id)
      transmit message
    else
      stop_stream_from self.class.stream_name(household_id)
    end
  end
end
