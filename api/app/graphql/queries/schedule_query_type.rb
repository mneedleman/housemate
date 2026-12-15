module Queries
  module ScheduleQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :schedule_presets, [ Types::SchedulePresetType, null: false ], null: false,
        description: "Schedules to offer for a task due on a date, most likely first: weekly and every 2 weeks " \
          "on its weekday, monthly on its day and on its weekday in the month, yearly on it, and never (a one-off)" do
        argument :date, GraphQL::Types::ISO8601Date
      end

      authed_field :schedule_label, String, null: false,
        description: "How a schedule reads, such as \"Monthly on the second Monday\". Refused if it isn't valid." do
        argument :schedule, Types::ScheduleInput
      end
    end

    def schedule_presets(date:)
      Schedule.presets(date)
    end

    def schedule_label(schedule:)
      raise GraphQL::ExecutionError, "Schedule #{schedule.errors.to_sentence}" unless schedule.valid?

      schedule.label
    end
  end
end
