module Types
  class ScheduleType < BaseObject
    description "How a task repeats: every `every` `unit`s, one interval after each time it's done, or on " \
      "set days (at most one kind of them, for its unit). See Schedule."

    field :every, Integer, null: false
    field :unit, Types::ScheduleUnitEnum, null: false
    field :weekdays, [ Integer ], null: false,
      description: "Weekly: the days of the week it's due on, 0 (Sunday) to 6"
    field :days, [ Integer ], null: false,
      description: "Monthly: the days of the month it's due on, 1 to 31, or -1 for the last day. A month " \
        "without the day uses its last day."
    field :weekdays_of_month, [ Types::WeekdayOfMonthType ], null: false,
      description: "Monthly: the weekdays in the month it's due on, such as the second Monday"
    field :dates, [ String ], null: false,
      description: "Yearly: the dates it's due on, as \"MM-DD\" (up to 12). February 29 is due on the 28th in other years."
    field :on_set_days, Boolean, null: false, method: :on_set_days?,
      description: "Due on set days, rather than one interval after each time it's done"
    field :label, String, null: false, description: "How it reads, such as \"Monthly on the second Monday\""
  end
end
