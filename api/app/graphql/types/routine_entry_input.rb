# An entry in one of a pet's care lists (see Pet::LISTS). Saving a section replaces the whole list.
module Types
  class RoutineEntryInput < BaseInputObject
    argument :task, String
    argument :time, String, required: false
  end
end
