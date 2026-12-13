module Suggestions
  # Who does what. Each of these is only ever shown to the person it's about, and says only what
  # they did themselves, or who did their task for them: never that a housemate is falling behind.
  module SharingRules
    # Shared rules: every task here repeats, is visible to the household, and isn't taking turns
    class SharingRule < Rule
      def self.shareable?(item) = repeating?(item) && !item.private? && item.rotation.nil?
    end

    # Assigned only to them, but a housemate does it nearly every time: hand it over
    class HandOver < SharingRule
      def self.call(context)
        context.items.filter_map do |item|
          next unless item.assignee_ids == [ context.user.id ] && shareable?(item)

          stats = context.stats(item)
          total = stats.completions.size
          other, times = stats.completions_by.except(context.user.id, nil).max_by { |id, count| [ count, -id ] }
          next if total < MIN_ACTIONS || other.nil? || times < total * 0.75
          next unless context.member_ids(item.household).include?(other)

          candidate(context, item:, score: 0.45,
            change: { "task" => { "assignee_ids" => [ other ] } },
            evidence: { "name" => context.name_of(other), "times" => times, "completions" => total })
        end
      end
    end

    # Assigned to one housemate, but they do it most of the time themselves: take turns
    class ShareTurns < SharingRule
      def self.call(context)
        context.items.filter_map do |item|
          next unless item.assignee_ids.size == 1 && item.assignee_id != context.user.id && shareable?(item)
          next unless context.member_ids(item.household).include?(item.assignee_id)

          stats = context.stats(item)
          total = stats.completions.size
          times = stats.completions_by.fetch(context.user.id, 0)
          next if times < 3 || times < total * 0.6

          candidate(context, item:, score: 0.4,
            change: { "rotation" => { "user_ids" => [ item.assignee_id, context.user.id ], "start" => item.assignee_id } },
            evidence: { "name" => context.name_of(item.assignee_id), "times" => times, "completions" => total })
        end
      end
    end

    # Nobody's assigned to it, it often goes wrong, and they're the one who usually does it
    class ClaimUnassigned < SharingRule
      def self.call(context)
        context.items.filter_map do |item|
          next unless item.assignee_ids.empty? && shareable?(item) && context.member_ids(item.household).size >= 2

          stats = context.stats(item)
          total = stats.completions.size
          times = stats.completions_by.fetch(context.user.id, 0)
          next if stats.troubles < 3 || total < 2 || times < total * 0.5

          candidate(context, item:, score: 0.35,
            change: { "task" => { "assignee_ids" => [ context.user.id ] } },
            evidence: { "troubles" => stats.troubles, "times" => times, "completions" => total })
        end
      end
    end

    # Shared between several people and often goes wrong: taking turns makes it one person's each
    # time. Offered to each of them; once one says yes, the others' no longer apply.
    class TakeTurnsInstead < SharingRule
      def self.call(context)
        context.my_items.filter_map do |item|
          next unless item.assignee_ids.size >= 2 && shareable?(item)

          stats = context.stats(item)
          next if stats.actions < MIN_ACTIONS || stats.troubles < stats.actions * 0.5

          candidate(context, item:, score: 0.45,
            change: { "rotation" => { "user_ids" => item.assignee_ids, "start" => item.assignee_ids.first } },
            evidence: { "people" => item.assignee_ids.size, "troubles" => stats.troubles, "actions" => stats.actions })
        end
      end
    end
  end
end
