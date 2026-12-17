module Types
  class CustodyType < BaseObject
    description "When a kid who splits their time between households is in one of them (Custody)"
    field :pattern, CustodyPatternEnum, null: false
    field :starts_on, GraphQL::Types::ISO8601Date, description: "alternate_weeks: the first day of a week they're here"
    field :weekdays, [ Integer, null: false ], null: false, description: "weekdays: the days they're here, 0 (Sunday) to 6"
    field :label, String, null: false, description: "In words: \"Every other week, starting Fris (from Dec 19)\" or \"Mon, Tue, Wed\""
  end
end
