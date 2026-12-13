# Suggestions: changes offered to someone whose tasks aren't working out, worked out from what
# they actually do (TimelineItemInstance). See project-spikes.md, "Suggestions for people who are
# struggling".
#
# - Generator runs weekly (lib/tasks/suggestions.rake): it looks for each pattern (the rules in
#   ScheduleRules, ReminderRules, SharingRules and LoadRules) and offers the best one.
# - OnTheSpot offers one as soon as a task is snoozed or skipped several times in a row.
# - Suggestion stores each one; Change applies and undoes it; Text words it.
#
# How they're shown depends on SUGGESTIONS:
# - on: shown in the app (the default outside production)
# - shadow: worked out and stored, but nobody sees them, to tune the rules against real
#   households first (the default in production)
# - off: not worked out at all
module Suggestions
  # How far back the patterns look
  WINDOW = 8.weeks
  # How many times a task has to have been done, skipped or snoozed in that time before any
  # pattern about it counts
  MIN_ACTIONS = 4
  # Nobody gets suggestions in their first weeks: there isn't enough to go on
  NEW_USER_GRACE = 3.weeks
  # At most one new suggestion a week each (a little under, so a late weekly run still counts)
  ONE_PER = 6.days
  # Left unanswered this long, a suggestion is taken back
  PENDING_FOR = 2.weeks
  # Once answered (or taken back), the same suggestion about the same task isn't offered again
  # for this long
  QUIET_FOR = 12.weeks
  # Turned down this often, a kind of suggestion is never offered again
  DISMISSALS_TO_STOP = 3
  # Not seen in the app for this long, someone is away: coming back, they're offered a fresh start
  AWAY_FOR = 14.days
  # Snoozed or skipped this many times in a row, a task gets a suggestion on the spot
  IN_A_ROW = 3
  # How long after a suggestion is applied its effect is measured (Outcomes)
  OUTCOME_AFTER = 4.weeks

  MODES = %w[on shadow off].freeze

  def self.mode
    value = ENV["SUGGESTIONS"].presence || (Rails.env.production? ? "shadow" : "on")
    MODES.include?(value) ? value : "shadow"
  end

  # Whether people see them
  def self.shown? = mode == "on"

  # Whether they're worked out at all
  def self.running? = mode != "off"

  # Whether someone can be offered one now
  def self.for?(user, now: Time.current)
    running? && user.suggestions_enabled? && user.created_at <= now - NEW_USER_GRACE
  end

  def self.recently_suggested?(user, now: Time.current)
    user.suggestions.where(created_at: (now - ONE_PER)..).exists?
  end

  def self.median(values) = percentile(values, 0.5)

  # The value `fraction` of the way through the sorted values (nil without any)
  def self.percentile(values, fraction)
    return if values.empty?

    sorted = values.sort
    position = (sorted.size - 1) * fraction
    lower = sorted[position.floor]
    upper = sorted[position.ceil]
    lower + (upper - lower) * (position - position.floor)
  end

  # A change worth offering one person, found by a rule
  Candidate = Data.define(:kind, :household, :item, :change, :evidence, :score)
end
