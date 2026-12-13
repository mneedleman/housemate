module Suggestions
  # Offers a change the moment a task has been snoozed or skipped IN_A_ROW times running, while the
  # person is looking at it: the snooze or skip response carries it (TimelineItem#suggestion). It
  # counts as their suggestion for the week.
  module OnTheSpot
    module_function

    def check!(item, user, now: Time.current)
      return if !Suggestions.for?(user, now:) || Suggestions.recently_suggested?(user, now:)

      latest = item.timeline_item_instances.order(created_at: :desc).limit(IN_A_ROW).to_a
      return unless latest.size == IN_A_ROW && latest.all? { |row| row.skip? || row.snooze? }

      context = Context.new(user, now:)
      return unless context.mine?(item)

      candidate = propose(context, item, context.stats(item))
      candidate && !context.suppressed?(candidate) && Generator.offer!(context, candidate)
    end

    # A due time that doesn't fit, if it's snoozed to the next day each time; otherwise repeating
    # less often
    def propose(context, item, stats)
      evidence = { "in_a_row" => IN_A_ROW }
      if ScheduleRules::RemoveDueTime.applies?(item, stats, at_least: IN_A_ROW)
        ScheduleRules::RemoveDueTime.check(context, item, stats, at_least: IN_A_ROW)&.then do |candidate|
          candidate.with(evidence: candidate.evidence.merge(evidence))
        end
      elsif Rule.repeating?(item) && item.repeat_days.empty?
        ScheduleRules::RepeatLessOften.propose(context, item, stats, evidence:, score: 1.0)
      end
    end
  end
end
