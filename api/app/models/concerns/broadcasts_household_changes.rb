# Announces creates, edits and deletes on HouseholdChannel once they're committed.
# The including model names the client query that should refetch.
module BroadcastsHouseholdChanges
  extend ActiveSupport::Concern

  class_methods do
    def broadcasts_household_changes(as:)
      after_commit { HouseholdChannel.changed(household_id, as) }
      # Moving it to another household changes the old household's list too
      after_update_commit do
        old_id = household_id_previously_was
        HouseholdChannel.changed(old_id, as) if saved_change_to_household_id? && old_id
      end
    end
  end
end
