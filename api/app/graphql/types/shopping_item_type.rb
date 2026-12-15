module Types
  class ShoppingItemType < BaseObject
    description "Something on a household's shared shopping list"

    field :id, GraphQL::Types::ID, null: false
    field :name, String, null: false
    field :note, String, description: "How many, which one: \"2\", \"the oat one\""
    field :added_by, UserType, method: :user, description: "Who added it; null once their account is deleted"
    field :created_at, GraphQL::Types::ISO8601DateTime, null: false
    field :bought_at, GraphQL::Types::ISO8601DateTime, description: "When it was ticked off; null while it's still to buy"
    field :bought_by, UserType, description: "Who ticked it off"
  end
end
