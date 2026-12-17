# When a kid who splits their time between households is in one of them: stored on their membership
# (HouseholdMembership#custody) as JSON. Without one, they're always here.
#
# - alternate_weeks: here for the 7 days from starts_on, away the 7 after, and so on, either way in
#   time. starts_on can be any day of the week, so the handover day is whatever suits.
# - weekdays: here on these days of every week (0 is Sunday).
#
# While a kid is away, tasks that are theirs alone here aren't due (TimelineItem moves the due date
# to the next day they're back) and turns at rotating tasks pass over them (Rotation).
class Custody
  PATTERNS = %w[alternate_weeks weekdays].freeze
  WEEKDAY_NAMES = %w[Sun Mon Tue Wed Thu Fri Sat].freeze

  attr_reader :pattern, :starts_on, :weekdays

  def self.from(value)
    return if value.blank?

    value = value.to_h.stringify_keys
    new(pattern: value["pattern"], starts_on: value["starts_on"], weekdays: value["weekdays"])
  end

  def initialize(pattern:, starts_on: nil, weekdays: nil)
    @pattern = pattern.to_s
    @starts_on = starts_on.presence && (starts_on.is_a?(Date) ? starts_on : Date.iso8601(starts_on.to_s))
    @weekdays = Array(weekdays).map(&:to_i).uniq.sort
  rescue Date::Error
    @starts_on = nil
  end

  def errors
    return [ "Pick how the kid splits their time" ] unless PATTERNS.include?(pattern)

    case pattern
    when "alternate_weeks" then starts_on ? [] : [ "Pick the first day of a week they're here" ]
    when "weekdays"
      if weekdays.empty? || weekdays.size == 7 then [ "Pick the days they're here (some, but not all)" ]
      elsif weekdays.any? { |day| !day.between?(0, 6) } then [ "Days of the week go from 0 (Sunday) to 6" ]
      else []
      end
    end
  end

  def valid? = errors.empty?

  def here_on?(date)
    case pattern
    when "alternate_weeks" then ((date - starts_on).to_i / 7).even?
    when "weekdays" then weekdays.include?(date.wday)
    else true
    end
  end

  # The first day on or after `date` they're here; `date` itself if they never are (which a valid
  # custody rules out)
  def next_here_on_or_after(date)
    (0..14).map { |offset| date + offset }.find { |day| here_on?(day) } || date
  end

  # "Every other week from Mon, Dec 14" or "Mon, Wed, Fri"
  def label
    case pattern
    when "alternate_weeks" then "Every other week, starting #{starts_on.strftime('%a')}s (from #{starts_on.strftime('%b %-d')})"
    when "weekdays" then weekdays.map { |day| WEEKDAY_NAMES[day] }.join(", ")
    end
  end

  def to_h
    pattern == "weekdays" ? { "pattern" => pattern, "weekdays" => weekdays } : { "pattern" => pattern, "starts_on" => starts_on&.iso8601 }
  end

  # Of these people (user ids), those who are kids away from this household on `date` by their custody
  def self.away_ids(user_ids, household_id, date)
    HouseholdMembership.where(household_id:, user_id: user_ids).where.not(custody: nil)
      .pluck(:user_id, :custody)
      .reject { |_, value| from(value)&.here_on?(date) != false }
      .map(&:first)
  end

  def self.for(user_id, household_id)
    from(HouseholdMembership.where(household_id:, user_id:).pick(:custody))
  end
end
