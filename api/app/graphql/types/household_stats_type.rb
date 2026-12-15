module Types
  class HouseholdStatsType < BaseObject
    description "Who did what in a household, and how often tasks were done on time, over the last `days` days"

    field :household, HouseholdType, null: false
    field :days, Integer, null: false
    field :since, GraphQL::Types::ISO8601DateTime, null: false
    field :done, Integer, null: false, description: "Everything marked done, by anyone (including people who've since left)"
    field :done_on_time, Integer, null: false
    field :done_with_due_date, Integer, null: false
    field :people, [ PersonStatsType ], null: false, description: "Each current member, most done first"
    field :tasks, [ TaskStatsType ], null: false,
      description: "Each task with anything recorded in the period, most done first. Tasks in the recovery bin are left out."
  end
end
