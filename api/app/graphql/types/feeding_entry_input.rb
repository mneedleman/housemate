# An entry in one of a pet's care lists (see Pet::LISTS). Saving a section replaces the whole list.
module Types
  class FeedingEntryInput < BaseInputObject
    argument :food, String
    with_options required: false do
      argument :time, String
      argument :amount, String
      argument :notes, String
    end
  end
end
