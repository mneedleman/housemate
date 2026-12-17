module Types
  class CustodyInput < BaseInputObject
    argument :pattern, CustodyPatternEnum
    argument :starts_on, GraphQL::Types::ISO8601Date, required: false, description: "alternate_weeks: the first day of a week they're here"
    argument :weekdays, [ Integer ], required: false, description: "weekdays: the days they're here, 0 (Sunday) to 6"

    def prepare
      args = to_h
      Custody.new(pattern: args[:pattern], starts_on: args[:starts_on], weekdays: args[:weekdays])
    end
  end
end
