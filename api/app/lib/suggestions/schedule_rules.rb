module Suggestions
  # When a task's schedule doesn't fit how it's actually done: how often it repeats, which days,
  # and its due time
  module ScheduleRules
    # Snoozed or skipped at least half the times anything's done to it: repeat it less often, as
    # often as it really gets done
    class RepeatLessOften < TaskRule
      def self.check(context, item, stats)
        return unless repeating?(item) && item.repeat_days.empty?
        return if stats.actions < MIN_ACTIONS || stats.completions.empty? || stats.put_off_share < 0.5
        # Snoozed to the next day each time, it's the due time that doesn't fit
        return if RemoveDueTime.applies?(item, stats)

        propose(context, item, stats, evidence: { "put_off" => stats.put_offs, "actions" => stats.actions },
          score: 0.5 + stats.put_off_share / 4)
      end

      # As often as it's really done, or half as often again, whichever is less often; with
      # nothing to go on, half as often
      def self.propose(context, item, stats, evidence:, score:)
        current = Interval.days_of(item)
        typical = stats.median_gap_days
        value, unit = Interval.from_days(typical ? [ typical, current * 1.5 ].max : current * 2)
        return if Interval.days(value, unit) <= current

        candidate(context, item:, evidence:, score:,
          change: { "task" => { "frequency_value" => value, "frequency_unit" => unit } })
      end
    end

    # Done late almost every time, and usually well after it's due: match the repeat to how often
    # it's really done
    class MatchHowOftenDone < TaskRule
      def self.check(context, item, stats)
        return unless repeating?(item) && item.repeat_days.empty? && stats.completions.size >= MIN_ACTIONS
        return unless (typical = stats.median_gap_days)

        current = Interval.days_of(item)
        return if typical < current * 1.4 || stats.late_share(1.day) < 0.75

        value, unit = Interval.from_days(typical)
        return if Interval.days(value, unit) <= current

        candidate(context, item:, score: 0.55,
          change: { "task" => { "frequency_value" => value, "frequency_unit" => unit } },
          evidence: { "typical_days" => typical.round, "late" => stats.late_count(1.day), "completions" => stats.completions.size })
      end
    end

    # Done well before it's due every time: repeat it more often
    class RepeatMoreOften < TaskRule
      def self.check(context, item, stats)
        return unless repeating?(item) && item.repeat_days.empty? && stats.completions.size >= MIN_ACTIONS

        current = Interval.days_of(item)
        early = stats.completions.all? { |completion| (late = completion.lateness) && late <= -(current * 0.25).days }
        typical = stats.median_gap_days
        return unless early && typical && typical <= current * 0.75

        value, unit = Interval.from_days(typical)
        return if Interval.days(value, unit) >= current

        candidate(context, item:, score: 0.3,
          change: { "task" => { "frequency_value" => value, "frequency_unit" => unit } },
          evidence: { "typical_days" => typical.round, "completions" => stats.completions.size })
      end
    end

    # Only ever snoozed or skipped, never done: ask whether it still needs repeating. As a one-off
    # it stays on the timeline, to do once.
    class StopRepeating < TaskRule
      def self.check(context, item, stats)
        return unless repeating?(item) && item.rotation.nil?
        return unless stats.completions.empty? && stats.put_offs >= MIN_ACTIONS
        # Long enough to tell
        return if item.created_at > context.now - 4.weeks

        candidate(context, item:, score: 0.7,
          change: { "task" => { "frequency_unit" => "never", "frequency_value" => nil, "repeat_days" => [] } },
          evidence: { "put_off" => stats.put_offs })
      end
    end

    # A weekly task done on the same other day most weeks: move it to that day
    class MoveToDay < TaskRule
      def self.check(context, item, stats)
        return unless item.weeks? && item.frequency_value == 1 && item.repeat_days.size <= 1
        return if stats.completions.size < MIN_ACTIONS

        day, times = stats.weekdays.tally.max_by { |weekday, count| [ count, -weekday ] }
        return if times < stats.completions.size * 0.75 || item.repeat_days == [ day ]

        candidate(context, item:, score: 0.5,
          change: { "task" => { "repeat_days" => [ day ] } },
          evidence: { "day" => day, "times" => times, "completions" => stats.completions.size })
      end
    end

    # Due on several days a week, but some of them are never done: drop those
    class DropDays < TaskRule
      def self.check(context, item, stats)
        return unless item.weeks? && item.repeat_days.size >= 2

        by_day = stats.instances.select(&:scheduled_for).group_by { |row| row.scheduled_for.in_time_zone(item.zone).wday }
        unused = item.repeat_days.select { |day| (rows = by_day[day] || []).size >= 3 && rows.none?(&:completion?) }
        return if unused.empty? || unused.size == item.repeat_days.size

        candidate(context, item:, score: 0.55,
          change: { "task" => { "repeat_days" => item.repeat_days - unused } },
          evidence: { "days" => unused })
      end
    end

    # Done after its due time most times, but the same day: move the due time to when it's done
    class MoveDueTime < TaskRule
      def self.check(context, item, stats)
        return unless item.due_time && stats.completions.size >= MIN_ACTIONS

        lateness = stats.completions.filter_map(&:lateness)
        same_day = lateness.count { |late| late.positive? && late < 1.day }
        return if lateness.size < MIN_ACTIONS || same_day < lateness.size * 0.75

        # Late enough to cover most of them
        hour = (Suggestions.percentile(stats.seconds_of_day, 0.75) / 1.hour).ceil
        due_time = format("%02d:00", hour)
        return if hour > 23 || due_time <= item.due_time

        candidate(context, item:, score: 0.45,
          change: { "task" => { "due_time" => due_time } },
          evidence: { "late" => same_day, "completions" => lateness.size })
      end
    end

    # Has a due time and is snoozed to the next day most times: the due time doesn't fit
    class RemoveDueTime < TaskRule
      # A snooze of up to this much past its due date is "to the next day"
      SHORT = 36.hours

      def self.applies?(item, stats, at_least: 3)
        return false unless item.due_time && stats.snoozes.size >= at_least && stats.snooze_share >= 0.5

        short_snoozes(stats) >= stats.snoozes.size * 0.75
      end

      def self.check(context, item, stats, at_least: 3)
        return unless applies?(item, stats, at_least:)

        candidate(context, item:, score: 0.6,
          change: { "task" => { "due_time" => nil } },
          evidence: { "snoozes" => stats.snoozes.size, "short" => short_snoozes(stats) })
      end

      def self.short_snoozes(stats)
        stats.snoozes.count { |row| row.scheduled_for && row.snoozed_until && row.snoozed_until - row.scheduled_for <= SHORT }
      end
    end

    # A one-off overdue for a couple of weeks: its date isn't real, so offer to take it off
    class UndateOneOff < TaskRule
      OVERDUE = 14.days

      def self.check(context, item, _stats)
        return unless item.one_off? && item.next_due_at && item.next_due_at < context.now - OVERDUE

        candidate(context, item:, score: 0.35,
          change: { "task" => { "next_due_at" => nil } },
          evidence: { "days_overdue" => ((context.now - item.next_due_at) / 1.day).floor })
      end
    end
  end
end
