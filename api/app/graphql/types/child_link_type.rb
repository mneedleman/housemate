module Types
  class ChildLinkType < BaseObject
    description "A code that adds a kid to another household (useChildLink), and makes whoever uses it one of their parents"
    field :code, String, null: false, description: "Only given when it's made"
    field :expires_at, GraphQL::Types::ISO8601DateTime, null: false
  end
end
