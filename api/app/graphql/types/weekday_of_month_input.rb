module Types
  class WeekdayOfMonthInput < BaseInputObject
    description "A weekday in the month, such as the second Monday"

    argument :week, Integer, description: "1 to 4, or -1 for the last"
    argument :weekday, Integer, description: "0 (Sunday) to 6 (Saturday)"
  end
end
