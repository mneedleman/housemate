module Types
  class CareTripType < BaseObject
    field :id, GraphQL::Types::ID, null: false
    field :sitter_name, String, null: false
    field :sitter_phone, String
    field :starts_on, GraphQL::Types::ISO8601Date, null: false
    field :ends_on, GraphQL::Types::ISO8601Date, null: false
    field :message, String, description: "The household's note to the sitter"
    field :pets, [ PetType, null: false ], null: false
    field :share_token, String, null: false,
      description: "Opens the care sheet (the careSheet query) without an account. Only members see it."
  end

  # What the sitter sees from the care sheet link, no account needed
  class CareSheetType < BaseObject
    field :sitter_name, String, null: false
    field :starts_on, GraphQL::Types::ISO8601Date, null: false
    field :ends_on, GraphQL::Types::ISO8601Date, null: false
    field :message, String
    field :household_name, String, null: false
    field :planned_by, String, description: "Who planned the trip, by first name"
    field :pets, [ PetType, null: false ], null: false

    def household_name = object.household.name
    def planned_by = object.user&.name.presence&.split&.first
  end
end
