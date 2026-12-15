module Suggestions
  # One pattern: looks at someone's tasks and history (Context) and returns the changes worth
  # offering them (Candidate), each scored by how sure the rule is (0 to 1). The kind is the class
  # name, e.g. RepeatLessOften is "repeat_less_often".
  class Rule
    def self.kind = name.demodulize.underscore

    # How long before the same suggestion about the same task can be offered again
    def self.quiet_for = QUIET_FOR

    def self.call(_context) = raise(NotImplementedError)

    # Without a task, it's filed under their current household, or any of theirs without one
    # (User#household is optional)
    def self.candidate(context, change:, evidence:, score:, item: nil, household: nil)
      household ||= item&.household || context.user.household || context.user.households.order(:id).first
      Candidate.new(kind:, household:, item:, change:, evidence:, score:)
    end

    # The value the database will hand back, so stored values compare equal to current ones
    def self.json(value)
      case value
      when Time, ActiveSupport::TimeWithZone then value.utc.iso8601
      when Schedule then value.to_h
      else value
      end
    end

    def self.repeating?(item) = item.schedule.present?

    # Repeating one interval after each time it's done: how often is something a rule can change
    def self.after_done?(item) = repeating?(item) && !item.on_set_days?

    # Weekly, every week: which weekdays (if any) is something a rule can change
    def self.every_week?(item) = item.schedule&.unit == "weeks" && item.schedule.every == 1

    def self.weekdays(item) = item.schedule&.weekdays || []

    # The task's schedule as a change: its own, with `changes` made
    def self.schedule_with(item, **changes) = { "schedule" => item.schedule.to_h.merge(changes.transform_keys(&:to_s)) }

    # Repeating every `value` `unit`s, one interval after each time it's done
    def self.repeat_every(value, unit) = { "schedule" => { "every" => value, "unit" => unit } }
  end
end
