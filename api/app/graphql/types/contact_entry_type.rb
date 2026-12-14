module Types
  class ContactEntryType < BaseObject
    graphql_name "ContactEntry"
    field :name, String, null: false
    field :role, String, description: "Vet, emergency vet, neighbor with a key…"
    field :phone, String
    field :notes, String
  end
end
