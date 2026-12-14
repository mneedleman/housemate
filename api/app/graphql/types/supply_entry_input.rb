# An entry in one of a pet's care lists (see Pet::LISTS). Saving a section replaces the whole list.
module Types
  class SupplyEntryInput < BaseInputObject
    argument :item, String
    argument :where, String, required: false
  end
end
