module Types
  class ScheduleUnitEnum < Types::BaseEnum
    description "What a schedule repeats in"

    Schedule::UNITS.each { |unit| value unit }
  end
end
