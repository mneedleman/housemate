# How a task repeats (TimelineItem#schedule): every `every` `unit`s, and either one interval after
# each time it's done, or on set days. A task with no schedule is a one-off, done once. See
# project-spikes.md, "Repeat schedules".
#
#   { "every" => 2, "unit" => "weeks" }                                       2 weeks after it's done
#   { "every" => 1, "unit" => "weeks", "weekdays" => [1, 4] }                 every Monday and Thursday
#   { "every" => 1, "unit" => "months", "days" => [1, 15] }                   the 1st and 15th
#   { "every" => 1, "unit" => "months", "days" => [-1] }                      the last day of the month
#   { "every" => 1, "unit" => "months",
#     "weekdays_of_month" => [{ "week" => 2, "weekday" => 1 }] }              the second Monday
#   { "every" => 1, "unit" => "years", "dates" => ["04-10", "12-10"] }        April 10 and December 10
#
# Weekdays are 0 (Sunday) to 6. Weeks of the month are 1 to 4, or -1 for the last. Days of the
# month are 1 to 31, or -1 for the last day; a month without the chosen day uses its last day, as
# February 29 does in other years. Stored as above (TimelineItem's schedule column, jsonb), with
# lists sorted and without repeats, so schedules that mean the same are equal.
class Schedule
  UNITS = %w[days weeks months years].freeze
  # Set days each unit can have
  SET_DAYS = { "weeks" => %w[weekdays], "months" => %w[days weekdays_of_month], "years" => %w[dates] }.freeze
  LISTS = %w[weekdays days weekdays_of_month dates].freeze
  MAX_DATES = 12
  ORDINALS = { 1 => "first", 2 => "second", 3 => "third", 4 => "fourth", -1 => "last" }.freeze
  DATE_FORMAT = /\A(\d{1,2})-(\d{1,2})\z/
  ICAL_DAYS = %w[SU MO TU WE TH FR SA].freeze

  attr_reader :every, :unit, :weekdays, :days, :weekdays_of_month, :dates

  # A schedule from what's stored or sent (a hash with string or symbol keys), or nil for none
  def self.from(value)
    case value
    when nil then nil
    when Schedule then value
    when Hash, ActionController::Parameters then new(**value.to_h.symbolize_keys.slice(:every, :unit, *LISTS.map(&:to_sym)))
    else raise ArgumentError, "Not a schedule: #{value.inspect}"
    end
  end

  def initialize(every:, unit:, weekdays: [], days: [], weekdays_of_month: [], dates: [])
    @every = every.is_a?(String) && every.match?(/\A\d+\z/) ? every.to_i : every
    @unit = unit.to_s
    @weekdays = ints(weekdays).uniq.sort
    # The last day after the rest
    @days = ints(days).uniq.sort_by { |day| day == -1 ? 32 : day }
    @weekdays_of_month = Array(weekdays_of_month).map { |pair| weekday_of_month_pair(pair) }.uniq
      .sort_by { |pair| [ pair["week"] == -1 ? 5 : pair["week"].to_i, pair["weekday"].to_i ] }
    @dates = Array(dates).map { |date| normalize_date(date) }.uniq.sort
  end

  def to_h
    { "every" => every, "unit" => unit }.merge(LISTS.to_h { |list| [ list, public_send(list) ] }.reject { |_, value| value.empty? })
  end

  def as_json(*) = to_h

  def ==(other) = other.is_a?(Schedule) && to_h == other.to_h
  alias eql? ==

  def hash = to_h.hash

  def inspect = "#<Schedule #{to_h}>"

  # Due on set days (on the calendar), not one interval after each time it's done
  def on_set_days? = LISTS.any? { |list| public_send(list).any? }

  def interval = every.public_send(unit)

  def valid? = errors.empty?

  def errors
    list = []
    list << "must repeat every 1 or more" unless every.is_a?(Integer) && every >= 1
    return list << "must repeat in days, weeks, months or years" unless UNITS.include?(unit)

    LISTS.each do |name|
      next if public_send(name).empty? || SET_DAYS.fetch(unit, []).include?(name)

      list << "can't have #{name.humanize(capitalize: false)} when it repeats in #{unit}"
    end
    list << "can be on days of the month or on weekdays in the month, not both" if days.any? && weekdays_of_month.any?
    list << "must be days of the week, from 0 (Sunday) to 6 (Saturday)" if weekdays.any? { |day| !weekday?(day) }
    list << "must be days of the month, from 1 to 31, or -1 for the last day" if days.any? { |day| !(day.is_a?(Integer) && (day.between?(1, 31) || day == -1)) }
    if weekdays_of_month.any? { |pair| !ORDINALS.key?(pair["week"]) || !weekday?(pair["weekday"]) }
      list << "must be weekdays in the month: week 1 to 4, or -1 for the last, and a weekday from 0 to 6"
    end
    list << "must be dates like 04-10 that exist" if dates.any? { |date| !date_parts(date) }
    list << "can have #{MAX_DATES} dates at most" if dates.size > MAX_DATES
    list
  end

  # On set days, the first set day after `date`: later in the same week, month or year, or once
  # those are past, the first in the one it next repeats in. Every 2 weeks, the week `date` is in
  # counts as one it's due in.
  def next_after(date)
    start = period_start(date)
    occurrences(start).find { |day| day > date } || occurrences(advance(start)).first
  end

  # The first set day on or after `date`: when choosing set days, it's first due on the next of
  # them, even repeating every few months (or weeks, or years): those are counted from there
  def first_on_or_after(date)
    start = period_start(date)
    occurrences(start).find { |day| day >= date } || occurrences(start.advance(unit.to_sym => 1)).first
  end

  # How it reads, in the badge, the form and suggestions: "Every Mon, Thu", "Monthly on the 1st and
  # 15th", "Monthly on the second Monday", "Yearly on April 10", "2 weeks after it's done"
  def label
    return after_done_label unless on_set_days?

    case unit
    when "weeks" then every == 1 ? "Every #{weekdays_label}" : "Every #{every} weeks on #{weekdays_label}"
    when "months" then "#{period_label('Monthly', 'months')} on the #{days.any? ? days_label : weekdays_of_month_label}"
    when "years" then "#{period_label('Yearly', 'years')} on #{dates_label}"
    end
  end

  # As iCalendar repeat rules (RFC 5545), for calendar sync: one rule, or one a date for yearly
  # dates, since iCalendar can't pair each month with its own day. After it's done, there's no
  # rule that says so: it's the interval from the next due date.
  def to_rrule
    freq = { "days" => "DAILY", "weeks" => "WEEKLY", "months" => "MONTHLY", "years" => "YEARLY" }.fetch(unit)
    base = "FREQ=#{freq};INTERVAL=#{every}"
    if weekdays.any? then [ "#{base};BYDAY=#{weekdays.map { |day| ICAL_DAYS[day] }.join(',')}" ]
    elsif days.any? then [ "#{base};BYMONTHDAY=#{days.join(',')}" ]
    elsif weekdays_of_month.any?
      [ "#{base};BYDAY=#{weekdays_of_month.map { |pair| "#{pair['week']}#{ICAL_DAYS[pair['weekday']]}" }.join(',')}" ]
    elsif dates.any? then dates.map { |date| month, day = date_parts(date); "#{base};BYMONTH=#{month};BYMONTHDAY=#{day}" }
    else [ base ]
    end
  end

  # What to offer for a task due on `date`, most likely first: [[label, schedule or nil (a one-off)]]
  def self.presets(date)
    week = (date.day - 1) / 7 + 1
    presets = [
      new(every: 1, unit: "weeks", weekdays: [ date.wday ]),
      new(every: 2, unit: "weeks", weekdays: [ date.wday ]),
      new(every: 1, unit: "months", days: [ date.day ]),
      (new(every: 1, unit: "months", days: [ -1 ]) if date == date.end_of_month),
      new(every: 1, unit: "months", weekdays_of_month: [ { "week" => week > 4 ? -1 : week, "weekday" => date.wday } ]),
      new(every: 1, unit: "years", dates: [ date.strftime("%m-%d") ])
    ].compact
    presets.map { |schedule| [ schedule.label, schedule ] } + [ [ "Never (do it once)", nil ] ]
  end

  private

  def int(value) = value.is_a?(String) && value.match?(/\A-?\d+\z/) ? value.to_i : value

  def ints(values) = Array(values).map { |value| int(value) }

  def weekday?(day) = day.is_a?(Integer) && day.between?(0, 6)

  # { "week" => 2, "weekday" => 1 }, from string or symbol keys; anything else is kept for errors to refuse
  def weekday_of_month_pair(pair)
    return { "week" => nil, "weekday" => nil } unless pair.respond_to?(:to_h)

    pair.to_h.transform_keys(&:to_s).slice("week", "weekday").transform_values { |value| int(value) }
  end

  # "4-10" → "04-10"; anything that isn't a date is kept as it is, for errors to refuse
  def normalize_date(date)
    (parts = date.to_s.match(DATE_FORMAT)) ? format("%02d-%02d", parts[1].to_i, parts[2].to_i) : date.to_s
  end

  # [month, day] for a date that exists in some year (February 29 does), or nil
  def date_parts(date)
    return unless (parts = date.match(DATE_FORMAT))

    month, day = parts[1].to_i, parts[2].to_i
    [ month, day ] if month.between?(1, 12) && day.between?(1, Date.new(2000, month, 1).end_of_month.day)
  end

  def period_start(date)
    case unit
    when "weeks" then date.beginning_of_week(:sunday)
    when "months" then date.beginning_of_month
    else date.beginning_of_year
    end
  end

  def advance(start) = start.advance(unit.to_sym => every)

  # The set days in the week, month or year starting at `start`, in order
  def occurrences(start)
    days_in = case unit
    when "weeks" then weekdays.map { |day| start + day }
    when "months" then days.any? ? days.map { |day| day_of_month(start, day) } : weekdays_of_month.map { |pair| weekday_of_month(start, pair) }
    else dates.map { |date| month, day = date_parts(date); day_of_month(Date.new(start.year, month, 1), day) }
    end
    days_in.uniq.sort
  end

  # The day in the month starting at `start`, or its last day if it hasn't got that one
  def day_of_month(start, day)
    last = start.end_of_month
    day == -1 ? last : start.change(day: [ day, last.day ].min)
  end

  def weekday_of_month(start, pair)
    weekday = pair["weekday"]
    if pair["week"] == -1
      last = start.end_of_month
      last - ((last.wday - weekday) % 7)
    else
      start + ((weekday - start.wday) % 7) + (pair["week"] - 1) * 7
    end
  end

  def after_done_label
    amount = every == 1 ? "A #{unit.singularize}" : "#{every} #{unit}"
    "#{amount} after it's done"
  end

  def period_label(one, plural) = every == 1 ? one : "Every #{every} #{plural}"

  # One day by its full name ("Monday"); several the short way ("Mon, Thu"), or "day", "weekday",
  # "weekend"
  def weekdays_label
    return Date::DAYNAMES[weekdays.first] if weekdays.size == 1
    return "day" if weekdays == (0..6).to_a
    return "weekday" if weekdays == (1..5).to_a
    return "weekend" if weekdays == [ 0, 6 ]

    # Monday first reads more naturally in a list
    weekdays.sort_by { |day| (day + 6) % 7 }.map { |day| Date::ABBR_DAYNAMES[day] }.join(", ")
  end

  def days_label
    days.map { |day| day == -1 ? "last day" : day.ordinalize }.to_sentence
  end

  # "second Monday"; "first and third Saturday"; "second Monday and last Friday"
  def weekdays_of_month_label
    by_weekday = weekdays_of_month.group_by { |pair| pair["weekday"] }
    by_weekday.sort_by { |weekday, _| (weekday + 6) % 7 }.map do |weekday, pairs|
      "#{pairs.map { |pair| ORDINALS[pair['week']] }.to_sentence} #{Date::DAYNAMES[weekday]}"
    end.to_sentence
  end

  # One date in full ("April 10"); several the short way ("Apr 10 and Dec 10")
  def dates_label
    names = dates.map do |date|
      month, day = date_parts(date) || [ nil, nil ]
      next date unless month

      "#{dates.size == 1 ? Date::MONTHNAMES[month] : Date::ABBR_MONTHNAMES[month]} #{day}"
    end
    names.to_sentence
  end
end
