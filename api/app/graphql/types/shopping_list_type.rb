module Types
  class ShoppingListType < BaseObject
    description "A household's shared shopping list"

    field :household, HouseholdType, null: false
    field :to_buy, [ ShoppingItemType ], null: false, description: "Still to buy, oldest first"
    field :bought, [ ShoppingItemType ], null: false,
      description: "Ticked off lately (within #{ShoppingItem::SHOW_BOUGHT_FOR.inspect}), most recent first"
    field :usual, [ String ], null: false,
      description: "What's bought most often lately and isn't on the list, for adding again in one tap"

    def household = object
    def to_buy = object.shopping_items.to_buy.includes(:user).order(:created_at, :id)
    def bought = object.shopping_items.bought.on_list.includes(:user, :bought_by).order(bought_at: :desc, id: :desc)
    def usual = ShoppingItem.usual_names(object)
  end
end
