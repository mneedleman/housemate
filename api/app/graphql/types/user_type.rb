module Types
  class UserType < BaseObject
    field :email, String, null: false
    field :id, ID, null: false
    field :name, String
    field :household_id, ID
    field :dynamic_item_colors, Boolean, null: false,
      description: "Color timeline items by where they are in their repeat cycle instead of by due status"
  end
end
