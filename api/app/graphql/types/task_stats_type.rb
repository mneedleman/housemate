module Types
  class TaskStatsType < BaseObject
    description "How one task went over a period"

    field :task, TimelineItemType, null: false
    field :done, Integer, null: false
    field :done_on_time, Integer, null: false
    field :done_with_due_date, Integer, null: false
    field :skipped, Integer, null: false
    field :snoozed, Integer, null: false
  end
end
