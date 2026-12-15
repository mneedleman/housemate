class Schedule
  # Stores a Schedule in a jsonb column (TimelineItem#schedule) and reads it back. Assigning a
  # hash (from a form, a suggestion's change, or a spec) makes it a Schedule; nil is no schedule.
  class Type < ActiveRecord::Type::Json
    def type = :schedule

    def deserialize(value) = Schedule.from(super)

    def cast(value)
      value = ActiveSupport::JSON.decode(value) if value.is_a?(String)
      Schedule.from(value)
    end

    def serialize(value) = super(value&.to_h)

    # Changed in place can't happen (it's a value object), but compare what's stored, as Json does
    def changed_in_place?(raw_old_value, new_value)
      deserialize(raw_old_value) != new_value
    end
  end
end
