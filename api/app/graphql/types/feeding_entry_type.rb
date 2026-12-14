module Types
  class FeedingEntryType < BaseObject
    graphql_name "FeedingEntry"
    field :food, String, null: false
    field :time, String, description: "Free text: \"7:00 AM\", \"Evening\", \"All day\""
    field :amount, String
    field :notes, String
  end
end
