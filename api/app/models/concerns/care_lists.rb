# Care info kept as lists of entries in JSON columns (Pet, ChildProfile), each edited a whole list
# at a time. The including model names its lists and each list's fields, the first of which every
# entry needs; `notes` is a plain list of strings.
module CareLists
  extend ActiveSupport::Concern

  MAX_ENTRIES = 30
  MAX_TEXT = 500

  # Trims every field, drops empty ones and entries with nothing in them, and keeps only known keys
  def self.clean_entries(entries, fields)
    Array(entries).filter_map do |entry|
      entry = entry.to_h.stringify_keys
      cleaned = fields.to_h { |field| [ field, entry[field].to_s.strip.presence ] }.compact
      cleaned.presence
    end
  end

  class_methods do
    def care_lists(lists)
      const_set(:LISTS, lists.freeze)
      lists.each do |list, fields|
        normalizes list, with: ->(entries) { CareLists.clean_entries(entries, fields) }
      end
      normalizes :notes, with: ->(notes) { Array(notes).filter_map { |note| note.to_s.strip.presence } }
      validate :care_lists_fit
    end
  end

  private

  def care_lists_fit
    self.class::LISTS.each do |list, (required, *)|
      entries = self[list]
      errors.add(list, "can have at most #{MAX_ENTRIES} entries") if entries.size > MAX_ENTRIES
      errors.add(list, "needs a #{required} for every entry") if entries.any? { |entry| entry[required].blank? }
      errors.add(list, "is too long") if entries.any? { |entry| entry.values.any? { |value| value.length > MAX_TEXT } }
    end
    errors.add(:notes, "can have at most #{MAX_ENTRIES} entries") if notes.size > MAX_ENTRIES
    errors.add(:notes, "is too long") if notes.any? { |note| note.length > MAX_TEXT }
  end
end
