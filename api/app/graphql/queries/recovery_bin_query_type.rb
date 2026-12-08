module Queries
  # Deleted tasks and leftovers, waiting to be restored or deleted for good. Like the lists
  # they came from, any member of their household can see them.
  module RecoveryBinQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :deleted_timeline_items, [ Types::TimelineItemType, null: false ], null: false,
        description: "Tasks in one household's recovery bin, most recently deleted first: the current household unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false,
          description: "A household you belong to; any other id returns an empty list"
      end

      authed_field :deleted_leftovers, [ Types::LeftoverType, null: false ], null: false,
        description: "Leftovers in one household's recovery bin, most recently deleted first: the current household unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false,
          description: "A household you belong to; any other id returns an empty list"
      end
    end

    def deleted_timeline_items(household_id: nil)
      return [] unless (household = recovery_bin_household(household_id))

      household.timeline_items.visible_to(current_user).only_deleted.includes(:household, :assignee).order(deleted_at: :desc, id: :desc)
    end

    def deleted_leftovers(household_id: nil)
      return [] unless (household = recovery_bin_household(household_id))

      household.leftovers.only_deleted.order(deleted_at: :desc, id: :desc)
    end

    private

    # Scoped through current_user.households, so you only see bins of households you're in
    def recovery_bin_household(household_id)
      household_id ? current_user.households.find_by(id: household_id) : current_user.household
    end
  end
end
