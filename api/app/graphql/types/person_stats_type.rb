module Types
  class PersonStatsType < BaseObject
    description "What one household member did over a period"

    field :user, UserType, null: false
    field :done, Integer, null: false, description: "Tasks they marked done"
    field :done_on_time, Integer, null: false, description: "Of those with a due date, how many were done on time"
    field :done_with_due_date, Integer, null: false, description: "How many of their completions had a due date"
    field :skipped, Integer, null: false
    field :snoozed, Integer, null: false
    field :share, Float, null: false, description: "Their part of everything done in the household, from 0 to 1"
  end
end
