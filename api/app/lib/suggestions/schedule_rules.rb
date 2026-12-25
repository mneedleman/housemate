module Suggestions
  # When a task's schedule doesn't fit how it's actually done: how often it repeats and which days
  module ScheduleRules
    # Snoozed or skipped at least half the times anything's done to it: repeat it less often, as
    # often as it really gets done
    class RepeatLessOften < TaskRule
      def self.check(context, item, stats)
        return unless after_done?(item)
        return if stats.actions < MIN_ACTIONS || stats.completions.empty? || stats.put_off_share < 0.5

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

        candidate(context, item:, evidence:, score:, change: { "task" => repeat_every(value, unit) })
      end
    end

    # Done late almost every time, and usually well after it's due: match the repeat to how often
    # it's really done
    class MatchHowOftenDone < TaskRule
      def self.check(context, item, stats)
        return unless after_done?(item) && stats.completions.size >= MIN_ACTIONS
        return unless (typical = stats.median_gap_days)

        current = Interval.days_of(item)
        return if typical < current * 1.4 || stats.late_share(1.day) < 0.75

        value, unit = Interval.from_days(typical)
        return if Interval.days(value, unit) <= current

        candidate(context, item:, score: 0.55, change: { "task" => repeat_every(value, unit) },
          evidence: { "typical_days" => typical.round, "late" => stats.late_count(1.day), "completions" => stats.completions.size })
      end
    end

    # Done well before it's due every time: repeat it more often
    class RepeatMoreOften < TaskRule
      def self.check(context, item, stats)
        return unless after_done?(item) && stats.completions.size >= MIN_ACTIONS

        current = Interval.days_of(item)
        early = stats.completions.all? { |completion| (late = completion.lateness) && late <= -(current * 0.25).days }
        typical = stats.median_gap_days
        return unless early && typical && typical <= current * 0.75

        value, unit = Interval.from_days(typical)
        return if Interval.days(value, unit) >= current

        candidate(context, item:, score: 0.3, change: { "task" => repeat_every(value, unit) },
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
          change: { "task" => { "schedule" => nil } },
          evidence: { "put_off" => stats.put_offs })
      end
    end

    # A weekly task done on the same other day most weeks: move it to that day
    class MoveToDay < TaskRule
      def self.check(context, item, stats)
        return unless every_week?(item) && weekdays(item).size <= 1
        return if stats.completions.size < MIN_ACTIONS

        day, times = stats.weekdays.tally.max_by { |weekday, count| [ count, -weekday ] }
        return if times < stats.completions.size * 0.75 || weekdays(item) == [ day ]

        candidate(context, item:, score: 0.5,
          change: { "task" => schedule_with(item, weekdays: [ day ]) },
          evidence: { "day" => day, "times" => times, "completions" => stats.completions.size })
      end
    end

    # Due on several days a week, but some of them are never done: drop those
    class DropDays < TaskRule
      def self.check(context, item, stats)
        return unless item.schedule&.unit == "weeks" && weekdays(item).size >= 2

        by_day = stats.instances.select(&:scheduled_for).group_by { |row| row.scheduled_for.in_time_zone(item.zone).wday }
        unused = weekdays(item).select { |day| (rows = by_day[day] || []).size >= 3 && rows.none?(&:completion?) }
        return if unused.empty? || unused.size == weekdays(item).size

        candidate(context, item:, score: 0.55,
          change: { "task" => schedule_with(item, weekdays: weekdays(item) - unused) },
          evidence: { "days" => unused })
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
