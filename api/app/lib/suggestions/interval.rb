module Suggestions
  # Turns a number of days into a repeat people would choose ("every 10 days", "every 2 weeks",
  # "every month"), and back
  module Interval
    module_function

    def from_days(days)
      days = [ days.round, 1 ].max
      if days < 14
        days % 7 == 0 ? [ days / 7, "weeks" ] : [ days, "days" ]
      elsif days < 8 * 7
        [ (days / 7.0).round, "weeks" ]
      elsif days < 365
        [ (days / 30.4).round, "months" ]
      else
        [ (days / 365.0).round, "years" ]
      end
    end

    def days(value, unit) = value.public_send(unit) / 1.day

    def days_of(item) = item.interval / 1.day

    # "every day", "every 3 days", "every week", "every 2 weeks"
    def label(value, unit)
      value == 1 ? "every #{unit.singularize}" : "every #{value} #{unit}"
    end
  end
end
