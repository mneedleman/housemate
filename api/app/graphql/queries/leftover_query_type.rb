module Queries
  module LeftoverQueryType
    extend ActiveSupport::Concern

    included do
      field :leftovers, [ Types::LeftoverType, null: false ], null: true,
        description: "Every member's leftovers in one household: the current one unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false,
          description: "A household you belong to; any other id returns an empty list"
      end

      field :leftover, Types::LeftoverType, null: false do
        argument :id, GraphQL::Types::ID
      end
    end

    def leftovers(household_id: nil)
      return unless current_user

      # Scoped through current_user.households, so you only see households you're in
      household = household_id ? current_user.households.find_by(id: household_id) : current_user.household
      return [] unless household

      household.leftovers.order(:use_by)
    end

    def leftover(id:)
      return unless current_user

      current_user.editable_leftovers.find(id)
    end
  end
end
