module Types
  class NotificationType < BaseObject
    field :id, ID, null: false
    field :kind, String, null: false
    field :message, String, null: false
    field :read, Boolean, null: false, method: :read?
    field :created_at, GraphQL::Types::ISO8601DateTime, null: false
    # Only the id: they may no longer belong to it, so its members and tasks aren't theirs to see
    field :household_id, ID
  end
end
