module Queries
  module ChildQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :children, [ Types::ChildType, null: false ], null: false,
        description: "The kids in a household: the current one unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false,
          description: "A household you belong to; any other id returns an empty list"
      end

      authed_field :child, Types::ChildType, null: false,
        description: "A kid in one of your households" do
        argument :id, GraphQL::Types::ID
      end

      authed_field :child_tasks, [ Types::TimelineItemType, null: false ], null: false,
        description: "What a kid has to do in a household (the current one unless householdId is given): tasks " \
          "assigned to them that are still to do, soonest due first" do
        argument :id, GraphQL::Types::ID
        argument :household_id, GraphQL::Types::ID, required: false
      end

      authed_field :task_submissions, [ Types::TaskSubmissionType, null: false ], null: false,
        description: "Tasks kids say they've done, waiting for a grown-up to check, oldest first: in a " \
          "household (the current one unless householdId is given)" do
        argument :household_id, GraphQL::Types::ID, required: false
      end
    end

    def children(household_id: nil)
      household = household_id ? current_user.households.find_by(id: household_id) : current_user.household
      household ? household.kids.includes(:child_profile).order(:name) : []
    end

    def child(id:) = find_child(id)

    def child_tasks(id:, household_id: nil)
      kid = find_child(id)
      household = household_id ? current_user.households.find(household_id) : current_user.household
      return [] unless household

      household.timeline_items.open.assigned_to(kid).includes(:household, :rotation)
        .order(Arel.sql("timeline_items.next_due_at ASC NULLS LAST"), :id)
    end

    def task_submissions(household_id: nil)
      household = household_id ? current_user.households.find_by(id: household_id) : current_user.household
      return [] unless household

      TaskSubmission.pending.where(timeline_item_id: household.timeline_items.select(:id))
        .includes(:child, timeline_item: [ :household, :rotation ]).order(:submitted_at)
    end

    private

    # Only kids who are in one of your households
    def find_child(id)
      User.kids.where(id: HouseholdMembership.where(household_id: current_user.households.select(:id)).select(:user_id))
        .find(id)
    end
  end
end
