module Types
  class TimelineItemType < BaseObject
    field :id, ID, null: false
    field :title, String, null: false
    field :body, String
    field :next_due_at, GraphQL::Types::ISO8601DateTime
    field :last_completed_at, GraphQL::Types::ISO8601DateTime
    field :frequency, String
    field :frequency_unit, String, method: :frequency_unit_formatted
    field :frequency_value, Integer
    field :household, Types::HouseholdType, null: false
    field :assignee, Types::UserType, description: "The household member responsible for it, if anyone"
    field :private, Boolean, null: false, method: :private?,
      description: "Only the person who added it can see it"
    field :added_by_me, Boolean, null: false, description: "Whether you added it; only you can change who sees it"
    field :deleted_at, GraphQL::Types::ISO8601DateTime, description: "When it went to the recovery bin; null unless it's there"

    def added_by_me
      object.user_id.present? && object.user_id == context[:current_user]&.id
    end
  end
end
