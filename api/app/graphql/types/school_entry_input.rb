# An entry in a kid's school and pickup list (see ChildProfile). Saving a section replaces the whole list.
module Types
  class SchoolEntryInput < BaseInputObject
    argument :item, String
    argument :details, String, required: false
  end
end
