module Types
  # What a babysitter sees about a kid on the care sheet: first name and age, not their birthday or parents
  class CareSheetChildType < BaseObject
    graphql_name "CareSheetChild"

    field :id, ID, null: false
    field :name, String, null: false, description: "First name"
    field :age, Integer
    field :allergies, String
    field :medications, [ MedicationEntryType, null: false ], null: false
    field :routine, [ RoutineEntryType, null: false ], null: false
    field :contacts, [ ContactEntryType, null: false ], null: false
    field :school, [ SchoolEntryType, null: false ], null: false
    field :notes, [ String, null: false ], null: false

    def name = object.name.split.first
    def profile = object.child_profile || object.build_child_profile

    %i[age allergies medications routine contacts school notes].each do |name|
      define_method(name) { profile.public_send(name) }
    end
  end
end
