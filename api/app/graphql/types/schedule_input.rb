module Types
  class ScheduleInput < BaseInputObject
    description "How a task repeats (see Schedule). Without set days, it's due one interval after each " \
      "time it's done; with them, on those days."

    argument :every, Integer
    argument :unit, Types::ScheduleUnitEnum
    with_options required: false do
      argument :weekdays, [ Integer ], description: "Weekly: days of the week, 0 (Sunday) to 6"
      argument :days, [ Integer ], description: "Monthly: days of the month, 1 to 31, or -1 for the last day"
      argument :weekdays_of_month, [ Types::WeekdayOfMonthInput ],
        description: "Monthly: weekdays in the month, such as the second Monday. Not with days."
      argument :dates, [ String ], description: "Yearly: dates as \"MM-DD\", up to 12"
    end

    # A Schedule, for the model (which checks it)
    def prepare
      args = to_h
      Schedule.new(every: args[:every], unit: args[:unit], weekdays: args[:weekdays] || [], days: args[:days] || [],
        weekdays_of_month: args[:weekdays_of_month] || [], dates: args[:dates] || [])
    end
  end
end
