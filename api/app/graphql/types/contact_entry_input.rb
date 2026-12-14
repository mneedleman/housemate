# An entry in one of a pet's care lists (see Pet::LISTS). Saving a section replaces the whole list.
module Types
  class ContactEntryInput < BaseInputObject
    argument :name, String
    with_options required: false do
      argument :role, String
      argument :phone, String
      argument :address, String
      argument :notes, String
    end
  end
end
