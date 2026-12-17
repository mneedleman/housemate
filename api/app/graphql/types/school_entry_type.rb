module Types
  class SchoolEntryType < BaseObject
    graphql_name "SchoolEntry"
    description "School, pickup and activities: \"Pickup\", \"3:15 at the side gate\""
    field :item, String, null: false
    field :details, String
  end
end
