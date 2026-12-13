module Suggestions
  # Too much at once: too many tasks on one day, or a pile of overdue ones
  module LoadRules
    # Several weekly tasks fall on the same day and they're the ones put off: move the one put off
    # most to the quietest day
    class SpreadOut < Rule
      BUSY = 4

      def self.call(context)
        weekly = context.my_items.select { |item| item.weeks? && item.frequency_value == 1 && item.repeat_days.size == 1 }
        by_day = weekly.group_by { |item| item.repeat_days.first }
        busy_day, tasks = by_day.max_by { |day, group| [ group.size, -day ] }
        return [] if tasks.nil? || tasks.size < BUSY

        stats = tasks.map { |item| context.stats(item) }
        actions = stats.sum(&:actions)
        return [] if actions < 6 || stats.sum(&:put_offs) < actions * 0.4

        # The quietest day, the soonest after the busy one on a tie
        quiet = (0..6).min_by { |day| [ by_day.fetch(day, []).size, (day - busy_day) % 7 ] }
        return [] if by_day.fetch(quiet, []).size >= tasks.size - 1

        worst = stats.max_by { |task_stats| [ task_stats.put_off_share, -task_stats.item.id ] }.item
        [ candidate(context, item: worst, score: 0.5,
          change: { "task" => { "repeat_days" => [ quiet ] } },
          evidence: { "day" => busy_day, "tasks_that_day" => tasks.size, "to" => quiet }) ]
      end
    end

    # A pile of overdue tasks: skip this round of all of them at once and start fresh. Fewer are
    # enough for someone who's been away (Context#away_days), who's offered it as they come back.
    class CatchUp < Rule
      PILE = 5
      PILE_AWAY = 3

      # A fresh start is worth offering again sooner than other suggestions
      def self.quiet_for = 4.weeks

      def self.call(context)
        overdue = context.my_items.select { |item| repeating?(item) && item.next_due_at && item.next_due_at < context.now }
        away = context.away_days
        return [] if overdue.size < (away ? PILE_AWAY : PILE)

        household = overdue.map(&:household).tally.max_by { |_, count| count }.first
        [ candidate(context, household:, score: away ? 0.9 : 0.75,
          change: { "skip" => overdue.map { |item| { "id" => item.id, "next_due_at" => json(item.next_due_at) } } },
          evidence: { "tasks" => overdue.size, "away_days" => away }.compact) ]
      end
    end
  end
end
