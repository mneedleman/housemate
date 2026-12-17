module Types
  class TaskSubmissionType < BaseObject
    description "A kid saying they've done a task, waiting for a grown-up to check it (or checked)"
    field :id, ID, null: false
    field :status, TaskSubmissionStatusEnum, null: false
    field :note, String, description: "Sent back: why"
    field :submitted_at, GraphQL::Types::ISO8601DateTime, null: false
    field :child, UserType, null: false
    field :task, TimelineItemType, null: false, method: :timeline_item
    field :reviewed_by, UserType
  end
end
