module Types
  class HistoryEntryType < BaseObject
    description "One time a task was done, skipped or snoozed"

    field :id, ID, null: false
    field :kind, HistoryKindEnum, null: false
    field :at, GraphQL::Types::ISO8601DateTime, null: false, method: :acted_at, description: "When it happened"
    field :due_at, GraphQL::Types::ISO8601DateTime, method: :scheduled_for, description: "When it was due then, if it had a due date"
    field :snoozed_until, GraphQL::Types::ISO8601DateTime, description: "Snoozed: the date it was put off to"
    field :user, UserType, description: "Who did it; null once their account is deleted"
    field :on_time, Boolean, method: :on_time?,
      description: "Done: whether it was done by when it was due (by its due time, or else on the day). Null otherwise, or without a due date."
    field :days_late, Integer, description: "Done: whole days after the day it was due (0 on the day or early). Null otherwise."
  end
end
