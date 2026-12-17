module Types
  class AllowancePayoutType < BaseObject
    field :id, ID, null: false
    field :points, Integer, null: false
    field :amount_cents, Integer, description: "What it was worth, at the point value then"
    field :note, String, description: "What it was for, such as a reward"
    field :paid_by, UserType
    field :created_at, GraphQL::Types::ISO8601DateTime, null: false
  end
end
