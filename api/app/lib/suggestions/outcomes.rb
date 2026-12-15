module Suggestions
  # What happened after a suggestion: OUTCOME_AFTER on, counts what happened in that time and in
  # the same time before (Suggestion#outcome). For a task, its history; for a setting, everything
  # the person did. deploy/report.sql sums them up by kind.
  #
  # Applied ones are measured from when they were applied: what applying did. Every other one
  # that's been answered or taken back, including the held-back comparison group, is measured from
  # when it was made, so all suggestions shown can be compared with those held back. That's the
  # fair comparison: the people who apply one aren't a random group.
  module Outcomes
    MEASURED = %w[applied undone dismissed declined expired held_back].freeze

    module_function

    def record!(now: Time.current)
      due = Suggestion.where(status: "applied", acted_at: ..now - OUTCOME_AFTER)
        .or(Suggestion.where(status: MEASURED - [ "applied" ], created_at: ..now - OUTCOME_AFTER))
      due.where(outcome: nil).includes(:user).find_each.count do |suggestion|
        Suggestions.safely(suggestion_id: suggestion.id) do
          at = from(suggestion)
          # Not touching updated_at: how long until the same suggestion can be offered again is
          # counted from it (Context#suppressed?)
          suggestion.update_columns(outcome: {
            "from" => at.utc.iso8601,
            "before" => measure(suggestion, (at - OUTCOME_AFTER)...at),
            "after" => measure(suggestion, at...(at + OUTCOME_AFTER)),
            "still_using" => still_using?(suggestion.user, at)
          })
        end
      end
    end

    def from(suggestion) = suggestion.applied? ? suggestion.acted_at : suggestion.created_at

    # due: the times it was due and dealt with, done or skipped (a snooze moves the due date
    # rather than settling it). Troubles per due date, (late + snoozes + skips) / due, is the
    # headline measure in deploy/report.sql.
    def measure(suggestion, period)
      rows = if suggestion.timeline_item_id
        TimelineItemInstance.where(timeline_item_id: suggestion.timeline_item_id)
      else
        TimelineItemInstance.where(user_id: suggestion.user_id)
      end.happened(period).to_a

      completions = rows.select(&:completion?)
      skips = rows.count(&:skip?)
      {
        "completions" => completions.size,
        "late" => completions.count { |row| (late = row.lateness) && late >= 1.day },
        "snoozes" => rows.count(&:snooze?),
        "skips" => skips,
        "due" => completions.size + skips
      }
    end

    # Whether they were still opening the app in the last week of the period measured
    def still_using?(user, at)
      user.last_seen_at.present? && user.last_seen_at >= at + OUTCOME_AFTER - 1.week
    end
  end
end
