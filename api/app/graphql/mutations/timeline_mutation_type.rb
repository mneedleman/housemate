module Mutations
  module TimelineMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :create_timeline_item, Types::TimelineItemType, null: true do
        argument :title, String
        with_options required: false do
          argument :body, String
          argument :frequency_unit, Types::FrequencyEnum
          argument :frequency_value, Integer
          argument :last_completed_at, GraphQL::Types::ISO8601DateTime
          argument :next_due_at, GraphQL::Types::ISO8601DateTime,
            description: "When it's first due. Defaults to one interval after lastCompletedAt."
          argument :assignee_id, GraphQL::Types::ID,
            description: "A member of your current household to make responsible for it"
          argument :private, GraphQL::Types::Boolean, default_value: false,
            description: "Only you can see it. Private tasks can't be assigned."
        end
      end

      authed_field :edit_timeline_item, Types::TimelineItemType, null: false do
        argument :id, GraphQL::Types::ID
        argument :title, String
        with_options required: false do
          argument :body, String
          argument :frequency_unit, Types::FrequencyEnum
          argument :frequency_value, Integer
          argument :last_completed_at, GraphQL::Types::ISO8601DateTime
          argument :next_due_at, GraphQL::Types::ISO8601DateTime,
            description: "Overrides the schedule; null clears it. Omitted, it's kept, unless the frequency changes (then it's rescheduled from lastCompletedAt)."
          argument :assignee_id, GraphQL::Types::ID,
            description: "A member of the item's household; null unassigns it. Omitted, it's kept."
          argument :private, GraphQL::Types::Boolean,
            description: "Only whoever added it can change this. Making it private unassigns it. Omitted, it's kept."
        end
      end

      authed_field :delete_timeline_item, GraphQL::Types::Boolean, null: false do
        argument :id, GraphQL::Types::ID
      end

      authed_field :complete_timeline_item, Types::TimelineItemType, null: true,
        description: "Mark an item done now and schedule its next due date. Any member of the item's household can do this." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :undo_complete_timeline_item, Types::TimelineItemType, null: false,
        description: "Take back a completion, putting its dates back as they were. Refused if it's been completed again since." do
        argument :id, GraphQL::Types::ID
        argument :completed_at, GraphQL::Types::ISO8601DateTime,
          description: "The completion to take back: the lastCompletedAt completeTimelineItem returned"
        argument :last_completed_at, GraphQL::Types::ISO8601DateTime, required: :nullable,
          description: "Its lastCompletedAt before that completion"
        argument :next_due_at, GraphQL::Types::ISO8601DateTime, required: :nullable,
          description: "Its nextDueAt before that completion"
      end

      authed_field :snooze_timeline_item, Types::TimelineItemType, null: false,
        description: "Put off an item until a later date without marking it done. Any member of the item's household can do this." do
        argument :id, GraphQL::Types::ID
        argument :snoozed_until, GraphQL::Types::ISO8601DateTime,
          description: "Its new due date: after it's due now, in the future, and at most a year away"
      end

      authed_field :undo_snooze_timeline_item, Types::TimelineItemType, null: false,
        description: "Take back a snooze, putting back the due date it had. Refused if its due date has changed since." do
        argument :id, GraphQL::Types::ID
        argument :snoozed_until, GraphQL::Types::ISO8601DateTime,
          description: "The snooze to take back: the nextDueAt snoozeTimelineItem returned"
        argument :next_due_at, GraphQL::Types::ISO8601DateTime,
          description: "Its nextDueAt before that snooze"
      end
    end

    def create_timeline_item(**item_args)
      TimelineItem.create!(**item_args, user: current_user, household: current_user.household)
    end

    def edit_timeline_item(id:, **item_args)
      item = current_user.household_timeline_items.find(id)
      # Null means leave it as it is, like omitting it
      item_args.delete(:private) if item_args[:private].nil?
      if item_args.key?(:private) && item_args[:private] != item.private? && item.user_id != current_user.id
        raise GraphQL::ExecutionError, "Only the person who added this task can change who sees it"
      end

      item.update!(**item_args)
      item
    end

    def delete_timeline_item(id:)
      current_user.household_timeline_items.find(id)&.destroy!
    end

    def complete_timeline_item(id:)
      item = current_user.household_timeline_items.find(id)
      item.complete!
      item
    end

    def undo_complete_timeline_item(id:, **dates)
      item = current_user.household_timeline_items.find(id)
      item.undo_complete!(**dates)
      item
    rescue TimelineItem::CompletedSince => e
      raise GraphQL::ExecutionError, e.message
    end

    def snooze_timeline_item(id:, snoozed_until:)
      item = current_user.household_timeline_items.find(id)
      item.snooze!(to: snoozed_until)
      item
    rescue TimelineItem::CannotSnooze => e
      raise GraphQL::ExecutionError, e.message
    end

    def undo_snooze_timeline_item(id:, snoozed_until:, next_due_at:)
      item = current_user.household_timeline_items.find(id)
      item.undo_snooze!(snoozed_until:, next_due_at:)
      item
    rescue TimelineItem::ChangedSince => e
      raise GraphQL::ExecutionError, e.message
    end
  end
end
