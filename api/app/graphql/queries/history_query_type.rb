module Queries
  module HistoryQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :household_stats, Types::HouseholdStatsType, null: true,
        description: "Who did what in a household, and how often tasks were done on time: your current household " \
          "unless householdId is given. Null if you're in no household. Paid for (Features: stats): refused with " \
          "FEATURE_UNAVAILABLE without it." do
        argument :household_id, GraphQL::Types::ID, required: false
        argument :days, Integer, required: false, default_value: 30,
          description: "How far back to look: #{HouseholdStats::PERIODS.join(', ')} days"
      end

      authed_field :done_tasks, [ Types::TimelineItemType, null: false ], null: false,
        description: "One-offs that have been done, most recent first: your current household unless householdIds is given. " \
          "Giving one a schedule (editTimelineItem) puts it back on the timeline." do
        argument :household_ids, [ GraphQL::Types::ID ], required: false
        argument :limit, Integer, required: false, default_value: 50, description: "At most 200"
      end
    end

    def household_stats(household_id: nil, days: 30)
      household = household_id ? current_user.households.find(household_id) : current_user.household
      return if household.nil?

      require_feature!(:stats, household:)
      raise GraphQL::ExecutionError, "Pick #{HouseholdStats::PERIODS.to_sentence(last_word_connector: ' or ')} days" unless
        HouseholdStats::PERIODS.include?(days)

      HouseholdStats.new(household:, viewer: current_user, days:)
    end

    def done_tasks(household_ids: nil, limit: 50)
      households = household_ids.nil? ? current_user.household : current_user.households.where(id: household_ids)
      TimelineItem.where(household: households).visible_to(current_user)
        .where(schedule: nil, next_due_at: nil).where.not(last_completed_at: nil)
        .includes(:household, :rotation)
        .order(last_completed_at: :desc, id: :desc)
        .limit(limit.clamp(1, 200))
    end
  end
end
