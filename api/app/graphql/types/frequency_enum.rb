module Types
  class FrequencyEnum < Types::BaseEnum
    # The singular names are accepted because TimelineItem.frequencyUnit returns "week" etc. when the
    # value is 1, and clients send that back; they map to the plural values TimelineItem's enum knows.
    value "days"
    value "day", value: "days"
    value "weeks"
    value "week", value: "weeks"
    value "months"
    value "month", value: "months"
    value "years"
    value "year", value: "years"
    value "never"
  end
end
