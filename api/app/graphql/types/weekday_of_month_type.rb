module Types
  class WeekdayOfMonthType < BaseObject
    description "A weekday in the month, such as the second Monday"

    field :week, Integer, null: false, description: "1 to 4, or -1 for the last"
    field :weekday, Integer, null: false, description: "0 (Sunday) to 6 (Saturday)"

    def week = object["week"]

    def weekday = object["weekday"]
  end
end
