module Types
  class SupplyEntryType < BaseObject
    graphql_name "SupplyEntry"
    field :item, String, null: false
    field :where, String
  end
end
