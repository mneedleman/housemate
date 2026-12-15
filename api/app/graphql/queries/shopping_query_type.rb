module Queries
  module ShoppingQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :shopping_list, Types::ShoppingListType, null: true,
        description: "A household's shared shopping list: your current household unless householdId is given. " \
          "Null if you're in no household." do
        argument :household_id, GraphQL::Types::ID, required: false
      end
    end

    def shopping_list(household_id: nil)
      household_id ? current_user.households.find(household_id) : current_user.household
    end
  end
end
