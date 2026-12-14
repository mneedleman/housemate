module Types
  class MedicationEntryType < BaseObject
    graphql_name "MedicationEntry"
    field :name, String, null: false
    field :dose, String
    field :schedule, String
    field :notes, String
  end
end
