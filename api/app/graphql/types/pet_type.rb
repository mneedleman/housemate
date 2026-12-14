module Types
  class PetType < BaseObject
    field :id, GraphQL::Types::ID, null: false
    field :name, String, null: false
    field :species, SpeciesEnum, null: false
    field :breed, String
    field :birthday, GraphQL::Types::ISO8601Date
    field :weight, String, description: "Free text, with units: \"68 lb\""
    field :allergies, String
    field :microchip, String
    field :feeding, [ FeedingEntryType, null: false ], null: false
    field :medications, [ MedicationEntryType, null: false ], null: false
    field :routine, [ RoutineEntryType, null: false ], null: false
    field :contacts, [ ContactEntryType, null: false ], null: false
    field :supplies, [ SupplyEntryType, null: false ], null: false
    field :notes, [ String, null: false ], null: false, description: "Quirks, house rules, things a sitter should know"
  end
end
