module Suggestions
  # Whether applied suggestions helped: OUTCOME_AFTER after one is applied, counts what happened in
  # that time and in the same time before it (Suggestion#outcome). For a task, its history; for a
  # setting, everything the person did. deploy/report.sql sums them up by kind.
  module Outcomes
    module_function

    def record!(now: Time.current)
      Suggestion.where(status: "applied", outcome: nil, acted_at: ..now - OUTCOME_AFTER).find_each.count do |suggestion|
        Suggestions.safely(suggestion_id: suggestion.id) do
          at = suggestion.acted_at
          suggestion.update!(outcome: {
            "before" => measure(suggestion, (at - OUTCOME_AFTER)...at),
            "after" => measure(suggestion, at...(at + OUTCOME_AFTER))
          })
        end
      end
    end

    def measure(suggestion, period)
      rows = if suggestion.timeline_item_id
        TimelineItemInstance.where(timeline_item_id: suggestion.timeline_item_id)
      else
        TimelineItemInstance.where(user_id: suggestion.user_id)
      end.happened(period).to_a

      completions = rows.select(&:completion?)
      {
        "completions" => completions.size,
        "late" => completions.count { |row| (late = row.lateness) && late >= 1.day },
        "snoozes" => rows.count(&:snooze?),
        "skips" => rows.count(&:skip?)
      }
    end
  end
end
