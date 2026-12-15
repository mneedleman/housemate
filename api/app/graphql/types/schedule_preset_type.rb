module Types
  class SchedulePresetType < BaseObject
    description "A schedule to offer for a task due on a given date, such as \"Monthly on the second Monday\""

    field :label, String, null: false
    field :schedule, Types::ScheduleType, description: "Null for a one-off"

    def label = object.first

    def schedule = object.last
  end
end
