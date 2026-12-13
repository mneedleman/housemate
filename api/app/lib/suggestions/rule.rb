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
    def self.json(value) = value.is_a?(Time) || value.is_a?(ActiveSupport::TimeWithZone) ? value.utc.iso8601 : value

    def self.repeating?(item) = !item.one_off? && item.interval.present?
  end
end
