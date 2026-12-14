# An entry in one of a pet's care lists (see Pet::LISTS). Saving a section replaces the whole list.
module Types
  class MedicationEntryInput < BaseInputObject
    argument :name, String
    with_options required: false do
      argument :dose, String
      argument :schedule, String
      argument :notes, String
    end
  end
end
