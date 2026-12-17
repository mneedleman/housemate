module Mutations
  module ShoppingMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :add_shopping_item, Types::ShoppingItemType, null: false,
        description: "Adds something to a household's shopping list: your current household unless householdId is " \
          "given. If it's already there to buy (by name, ignoring case), that item is returned unchanged." do
        argument :name, String
        argument :note, String, required: false
        argument :household_id, GraphQL::Types::ID, required: false
      end

      authed_field :edit_shopping_item, Types::ShoppingItemType, null: false,
        description: "Changes an item's name or note. Anyone in its household can do this; only the arguments given change." do
        argument :id, GraphQL::Types::ID
        argument :name, String, required: false
        argument :note, String, required: false
      end

      authed_field :set_shopping_item_bought, Types::ShoppingItemType, null: false,
        description: "Ticks an item off (bought: true), recording who by, or puts it back to buy (false)." do
        argument :id, GraphQL::Types::ID
        argument :bought, GraphQL::Types::Boolean
      end

      authed_field :delete_shopping_item, GraphQL::Types::Boolean, null: false,
        description: "Takes an item off the list for good. Anyone in its household can do this." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :clear_bought_shopping_items, GraphQL::Types::Int, null: false,
        description: "Takes everything ticked off off the list now, rather than after a while. Returns how many." do
        argument :household_id, GraphQL::Types::ID, required: false
      end
    end

    # The household is locked while it looks, so two adds at once (a double tap, or two
    # housemates) can't both miss the other and list it twice
    def add_shopping_item(name:, note: nil, household_id: nil)
      household = shopping_household(household_id)
      household.with_lock do
        household.shopping_items.to_buy.named(name).first ||
          household.shopping_items.create!(name:, note:, user: current_user)
      end
    end

    def edit_shopping_item(id:, **changes)
      item = shopping_item(id)
      item.update!(**changes)
      item
    end

    def set_shopping_item_bought(id:, bought:)
      item = shopping_item(id)
      bought ? item.mark_bought!(by: current_user) : item.unmark_bought!
      item
    end

    def delete_shopping_item(id:)
      shopping_item(id).destroy!
      true
    end

    # Kept for "usual" re-adding: only hidden from the list, by dating them past SHOW_BOUGHT_FOR
    def clear_bought_shopping_items(household_id: nil)
      household = shopping_household(household_id)
      cleared = household.shopping_items.bought.on_list
        .update_all(bought_at: Time.current - ShoppingItem::SHOW_BOUGHT_FOR - 1.second)
      HouseholdChannel.changed(household.id, "shoppingList") if cleared.positive?
      cleared
    end

    private

    def shopping_household(household_id)
      household = household_id ? current_user.households.find(household_id) : current_user.household
      raise GraphQL::ExecutionError, "Join or create a household first" unless household

      household
    end

    def shopping_item(id)
      ShoppingItem.where(household_id: current_user.households.select(:id)).find(id)
    end
  end
end
