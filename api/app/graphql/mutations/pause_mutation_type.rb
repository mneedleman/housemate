module Mutations
  module PauseMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :create_pause, Types::PauseType, null: false,
        description: "Pauses your tasks while you're away, in every household you're in; or, with householdId, " \
          "every task in that household. Due dates in it move to the first one after it ends." do
        argument :starts_on, GraphQL::Types::ISO8601Date
        argument :ends_on, GraphQL::Types::ISO8601Date, description: "The last day away"
        argument :household_id, GraphQL::Types::ID, required: false
      end

      authed_field :edit_pause, Types::PauseType, null: false,
        description: "Changes a pause's dates: your own, or one for a household you're in. Its due dates move to fit." do
        argument :id, GraphQL::Types::ID
        with_options required: false do
          argument :starts_on, GraphQL::Types::ISO8601Date
          argument :ends_on, GraphQL::Types::ISO8601Date
        end
      end

      authed_field :end_pause, Types::PauseType, null: true,
        description: "Ends a pause now: tasks carry on from today. Cancels one that hasn't started (or started " \
          "today), putting its due dates back; then it returns null." do
        argument :id, GraphQL::Types::ID
        argument :today, GraphQL::Types::ISO8601Date, required: false,
          description: "Your today, where you are; defaults to the server's"
      end
    end

    def create_pause(starts_on:, ends_on:, household_id: nil)
      raise GraphQL::ExecutionError, "Pick a start date that isn't in the past" if starts_on < Date.current - 1

      owner = household_id ? { household: current_user.households.find(household_id) } : { user: current_user }
      Pause.create!(**owner, starts_on:, ends_on:, created_by: current_user)
    end

    def edit_pause(id:, **dates)
      pause = editable_pause(id)
      raise GraphQL::ExecutionError, "That pause is over" if pause.ends_on < Date.current - 1

      pause.update!(**dates)
      pause
    end

    def end_pause(id:, today: Date.current)
      pause = editable_pause(id)
      if pause.starts_on >= today
        pause.destroy!
        nil
      else
        pause.update!(ends_on: [ today - 1, pause.ends_on ].min)
        pause
      end
    end

    private

    def editable_pause(id)
      pause = Pause.current.seen_in(current_user.households.select(:id)).or(Pause.where(user: current_user)).find(id)
      raise GraphQL::ExecutionError, "Only they can change their own pause" unless pause.editable_by?(current_user)

      pause
    end
  end
end
