module Suggestions
  # When tasks go overdue and reminders could help: turning them on, unmuting a household, or
  # sending them at a better hour
  module ReminderRules
    # Tasks go overdue and no device gets push notifications
    class TurnOnReminders < Rule
      def self.call(context)
        return [] if !WebPushConfig.enabled? || context.user.push_subscriptions.exists?
        return [] if (late = context.late_items(1.day)).size < 2

        [ candidate(context, household: late.first.household, score: 0.8,
          change: { "push" => true }, evidence: { "late_tasks" => late.size }) ]
      end
    end

    # Tasks go overdue in a household whose reminders they've muted
    class UnmuteHousehold < Rule
      def self.call(context)
        muted = context.user.household_memberships.where(reminders_muted: true).pluck(:household_id)
        late = context.late_items(1.day)
        muted.filter_map do |household_id|
          there = late.select { |item| item.household_id == household_id }
          next if there.size < 2

          candidate(context, household: there.first.household, score: 0.7,
            change: { "membership" => { "reminders_muted" => false } },
            evidence: { "late_tasks" => there.size })
        end
      end
    end

    # Overdue notices are off, and tasks go many days overdue
    class OverdueNoticesOn < Rule
      SETTINGS = %w[notify_overdue_1_day notify_overdue_5_days].freeze

      def self.call(context)
        off = SETTINGS.reject { |setting| context.user.public_send(setting) }
        return [] if off.empty? || (late = context.late_items(5.days)).size < 2

        [ candidate(context, household: late.first.household, score: 0.6,
          change: { "user" => off.index_with(true) }, evidence: { "late_tasks" => late.size }) ]
      end
    end

    # They get things done at much the same time of day, hours from when reminders arrive: send
    # them an hour before
    class ReminderHour < Rule
      def self.call(context)
        completions = context.my_completions
        return [] if completions.size < 6

        zone = context.user.reminder_time_zone
        hours = completions.map { |completion| completion.completed_at.in_time_zone(zone).hour }
        spread = Suggestions.percentile(hours, 0.75) - Suggestions.percentile(hours, 0.25)
        usual = Suggestions.median(hours).round
        hour = (usual - 1).clamp(0, 23)
        return [] if spread > 4 || (hour - context.user.notification_hour).abs < 3

        [ candidate(context, score: 0.4,
          change: { "user" => { "notification_hour" => hour } },
          evidence: { "usual_hour" => usual, "completions" => completions.size }) ]
      end
    end
  end
end
