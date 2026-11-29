# Tells everyone viewing a household that its tasks or leftovers changed, so their browsers
# refetch. Messages only name what changed ({ changed: "timelineItems" }); the data itself
# still comes through GraphQL, with its usual permission checks.
class HouseholdChannel < ApplicationCable::Channel
  def self.stream_name(household_id) = "household:#{household_id}"

  def self.changed(household_id, what)
    ActionCable.server.broadcast(stream_name(household_id), { changed: what })
  end

  def subscribed
    household = current_user.households.find_by(id: params[:household_id])
    household ? stream_from(self.class.stream_name(household.id)) : reject
  end
end
