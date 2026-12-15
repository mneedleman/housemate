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
  # How long after a suggestion is applied (or held back) its effect is measured (Outcomes)
  OUTCOME_AFTER = 4.weeks
  # The share of suggestions held back, never shown, as a comparison group (Suggestion, held_back)
  HOLD_BACK = 0.1

  MODES = %w[on shadow off].freeze

  # Case and spaces don't matter. Anything else unknown is treated as shadow (nobody sees them by
  # mistake), and warned about at boot (config/initializers/suggestions.rb).
  def self.mode
    value = configured_mode || (Rails.env.production? ? "shadow" : "on")
    MODES.include?(value) ? value : "shadow"
  end

  def self.configured_mode = ENV["SUGGESTIONS"].to_s.strip.downcase.presence

  # Says so if SUGGESTIONS is set to something it doesn't know, which would otherwise only show as
  # suggestions quietly staying hidden
  def self.warn_if_unknown_mode
    value = configured_mode
    return if value.nil? || MODES.include?(value)

    message = "SUGGESTIONS=#{ENV['SUGGESTIONS'].inspect} isn't one of #{MODES.join(', ')}: treating it as shadow"
    Rails.logger.warn(message)
    Sentry.capture_message(message, level: :warning)
  end

  # Whether people see them
  def self.shown? = mode == "on"

  # Whether they're worked out at all
  def self.running? = mode != "off"

  # Whether someone can be offered one now
  def self.for?(user, now: Time.current)
    running? && user.suggestions_enabled? && user.created_at <= now - NEW_USER_GRACE
  end

  # Held-back ones count: they take the place of the one that would have been shown
  def self.recently_suggested?(user, now: Time.current)
    user.suggestions.where(created_at: (now - ONE_PER)..).exists?
  end

  # Whether a new suggestion goes into the comparison group, at random
  def self.hold_back? = rand < HOLD_BACK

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

  # Runs work that's extra to what someone asked for (offering or taking back a suggestion), so a
  # failure in it is reported rather than failing the request or the weekly run it's part of.
  # Nil when it fails.
  def self.safely(**context)
    yield
  rescue StandardError => e
    Rails.logger.error("Suggestions: #{e.class}: #{e.message} #{context.inspect}")
    Sentry.capture_exception(e, extra: context)
    nil
  end

  # A change worth offering one person, found by a rule
  Candidate = Data.define(:kind, :household, :item, :change, :evidence, :score)
end
