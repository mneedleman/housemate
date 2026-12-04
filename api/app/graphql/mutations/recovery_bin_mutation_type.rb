module Mutations
  # Restoring from, or deleting for good out of, the recovery bin. Any member of the item's
  # household can do either.
  module RecoveryBinMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :restore_timeline_item, Types::TimelineItemType, null: false,
        description: "Put a deleted task back on its household's timeline" do
        argument :id, GraphQL::Types::ID
      end

      authed_field :restore_leftover, Types::LeftoverType, null: false,
        description: "Put a deleted leftover back in its household's list" do
        argument :id, GraphQL::Types::ID
      end

      authed_field :purge_timeline_item, GraphQL::Types::Boolean, null: false,
        description: "Delete a task in the recovery bin for good" do
        argument :id, GraphQL::Types::ID
      end

      authed_field :purge_leftover, GraphQL::Types::Boolean, null: false,
        description: "Delete a leftover in the recovery bin for good" do
        argument :id, GraphQL::Types::ID
      end
    end

    def restore_timeline_item(id:)
      current_user.household_timeline_items.only_deleted.find(id).restore_from_bin!
    end

    def restore_leftover(id:)
      leftover = current_user.household_leftovers.only_deleted.find(id)
      leftover.restore!
      leftover
    end

    def purge_timeline_item(id:)
      current_user.household_timeline_items.only_deleted.find(id).really_destroy!
      true
    end

    def purge_leftover(id:)
      current_user.household_leftovers.only_deleted.find(id).really_destroy!
      true
    end
  end
end
