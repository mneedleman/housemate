module Mutations
  module LeftoverMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :create_leftover, Types::LeftoverType, null: true do
        argument :name, String
        argument :trash_by, GraphQL::Types::ISO8601DateTime
        with_options required: false do
          argument :allergens, String
          argument :use_by, GraphQL::Types::ISO8601DateTime
        end
      end

      authed_field :edit_leftover, Types::LeftoverType, null: false,
        description: "Any member of the leftover's household can do this." do
        argument :id, GraphQL::Types::ID
        argument :name, String
        argument :trash_by, GraphQL::Types::ISO8601DateTime
        with_options required: false do
          argument :allergens, String
          argument :use_by, GraphQL::Types::ISO8601DateTime
        end
      end

      authed_field :delete_leftover, GraphQL::Types::Boolean, null: false,
        description: "Remove a leftover once it's eaten or tossed. Any member of its household can do this." do
        argument :id, GraphQL::Types::ID
      end
    end

    def create_leftover(**leftover_args)
      Leftover.create!(**leftover_args, user: current_user, household: current_user.household)
    end

    def edit_leftover(id:, **leftover_args)
      leftover = current_user.household_leftovers.find(id)

      leftover.update!(**leftover_args)
      leftover
    end

    def delete_leftover(id:)
      current_user.household_leftovers.find(id).destroy!
      true
    end
  end
end
