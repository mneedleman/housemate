module Mutations
  module TimelineMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :create_timeline_item, Types::TimelineItemType, null: true do
        argument :title, String
        with_options required: false do
          argument :body, String
          argument :schedule, Types::ScheduleInput,
            description: "How it repeats. Omitted or null, it's a one-off."
          argument :last_completed_at, GraphQL::Types::ISO8601DateTime
          argument :next_due_at, GraphQL::Types::ISO8601DateTime,
            description: "When it's first due. Defaults to one interval after lastCompletedAt, or on set days, the next of them (today included)."
          argument :due_time, String, deprecation_reason: "Tasks no longer have a due time: they're due on a day. Ignored; kept only so apps loaded before the change keep working."
          argument :time_zone, String,
            description: "The time zone the schedule's set days are in, such as \"Europe/London\". Defaults to yours."
          argument :assignee_ids, [ GraphQL::Types::ID ],
            description: "Members of your current household to make responsible for it. Not with rotationUserIds: a task that takes turns is one person's at a time."
          argument :assignee_id, GraphQL::Types::ID,
            description: "With rotationUserIds, who goes first. Otherwise one member to make responsible for it, like assigneeIds with one."
          argument :private, GraphQL::Types::Boolean, default_value: false,
            description: "Only you can see it. Private tasks can't be assigned."
          argument :rotation_user_ids, [ GraphQL::Types::ID ],
            description: "Members who take turns at it, in order (at least two); completing it passes it to the next. assigneeId says who goes first (defaults to the first)."
          argument :checklist, [ String ], description: "Steps within it, in order, ticked off one at a time"
          argument :points, Integer, description: "What doing it earns toward a kid's allowance"
          argument :request_id, String,
            description: "Any id the app picks for this task, up to 64 characters, sent again with every retry. If a task was " \
              "already added with it (an error hid that it worked), that task is returned, not added again."
        end
      end

      authed_field :edit_timeline_item, Types::TimelineItemType, null: false do
        argument :id, GraphQL::Types::ID
        argument :title, String
        with_options required: false do
          argument :body, String
          argument :schedule, Types::ScheduleInput,
            description: "How it repeats; null makes it a one-off. Omitted, it's kept. Changing it reschedules it: on set days, " \
              "to the next of them (today included); otherwise one interval after lastCompletedAt."
          argument :last_completed_at, GraphQL::Types::ISO8601DateTime
          argument :next_due_at, GraphQL::Types::ISO8601DateTime,
            description: "Overrides the schedule; null clears it. Omitted, it's kept, unless the schedule changes (see schedule)."
          argument :due_time, String, deprecation_reason: "Tasks no longer have a due time: they're due on a day. Ignored; kept only so apps loaded before the change keep working."
          argument :time_zone, String,
            description: "The time zone the schedule's set days are in. Omitted, it's kept."
          argument :assignee_ids, [ GraphQL::Types::ID ],
            description: "Members of the item's household responsible for it; empty unassigns it. Omitted (or null), they're kept. Not while it rotates, or with rotationUserIds: a task that takes turns is one person's at a time."
          argument :assignee_id, GraphQL::Types::ID,
            description: "While it rotates (or with rotationUserIds), whose turn it is. Otherwise one member to make responsible for it in place of anyone else; null unassigns it. Omitted, it's kept."
          argument :private, GraphQL::Types::Boolean,
            description: "Only whoever added it can change this. Making it private unassigns it and stops it rotating. Omitted, it's kept."
          argument :rotation_user_ids, [ GraphQL::Types::ID ],
            description: "Members who take turns at it, in order (at least two); completing it passes it to the next. assigneeId says who goes first; omitted, whoever has it keeps it if they're in the rotation. Empty stops it rotating. Omitted (or null), it's kept."
          argument :checklist, [ String ], description: "Steps within it, in order; empty clears them. Omitted (or null), they're kept."
          argument :points, Integer, description: "What doing it earns toward a kid's allowance; null: nothing. Omitted, it's kept."
        end
      end

      authed_field :delete_timeline_item, GraphQL::Types::Boolean, null: false do
        argument :id, GraphQL::Types::ID
      end

      authed_field :complete_timeline_item, Types::TimelineItemType, null: true,
        description: "Mark an item done now and schedule its next due date. Any member of the item's household can do this. " \
          "If a kid says they've done it (waiting to be checked), this approves that: it's marked done by them, when they said so." do
        argument :id, GraphQL::Types::ID
        argument :next_due_at, GraphQL::Types::ISO8601DateTime, required: false,
          description: "The nextDueAt you saw (null: none). If it's changed since, say a housemate has just marked it done, " \
            "it's refused rather than done twice. Omitted, it isn't checked."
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
        description: "Put off an item until a later date without marking it done. Any member of the item's household can do this. " \
          "Already put off until that date, it's left as it is." do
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

      authed_field :skip_timeline_item, Types::TimelineItemType, null: false,
        description: "Skip the time a repeating item is due without doing it: it moves on to the due date after (until that's in the future), and the skip is recorded. It isn't marked done, and taking turns, whoever has it keeps it. Any member of the item's household can do this." do
        argument :id, GraphQL::Types::ID
        argument :next_due_at, GraphQL::Types::ISO8601DateTime, required: false,
          description: "The nextDueAt you saw. If it's changed since, say it's just been skipped, it's refused rather than " \
            "skipping the next one too. Omitted, it isn't checked."
      end

      authed_field :undo_skip_timeline_item, Types::TimelineItemType, null: false,
        description: "Take back a skip, putting back the due date it had. Refused if its due date has changed since." do
        argument :id, GraphQL::Types::ID
        argument :skipped_until, GraphQL::Types::ISO8601DateTime,
          description: "The skip to take back: the nextDueAt skipTimelineItem returned"
        argument :next_due_at, GraphQL::Types::ISO8601DateTime,
          description: "Its nextDueAt before that skip"
      end

      authed_field :set_timeline_item_reminders_muted, Types::TimelineItemType, null: false,
        description: "Turns the current user's reminders and overdue notices about one task off (muted) or back on. Nobody else's change." do
        argument :id, GraphQL::Types::ID
        argument :muted, GraphQL::Types::Boolean
      end
    end

    # due_time is ignored (deprecated): tasks are due on a day
    def create_timeline_item(rotation_user_ids: nil, request_id: nil, due_time: nil, **item_args) # rubocop:disable Lint/UnusedMethodArgument
      raise GraphQL::ExecutionError, "requestId is too long" if request_id && request_id.size > 64
      if request_id && (added = added_by_request(request_id))
        return added
      end

      require_feature!(:points, household: current_user.household) if item_args[:points]
      item_args[:request_id] = request_id
      item_args[:time_zone] ||= current_user.time_zone
      take_assignee_ids(item_args, rotating: rotation_user_ids.present?)
      return TimelineItem.create!(**item_args, user: current_user, household: current_user.household) if rotation_user_ids.blank?

      # Whoever goes first is assigned by the rotation, once it exists
      start = item_args.delete(:assignee_id)
      TimelineItem.transaction do
        TimelineItem.create!(**item_args, user: current_user, household: current_user.household)
          .rotate_between!(rotation_user_ids, start:)
      end
    rescue ActiveRecord::RecordNotUnique
      # The same request at the same moment, which added it first
      raise unless request_id && (added = added_by_request(request_id))

      added
    end

    # Including one deleted since: that's still what that request did
    def added_by_request(request_id) = TimelineItem.with_deleted.find_by(user: current_user, request_id:)

    def edit_timeline_item(id:, rotation_user_ids: nil, due_time: nil, **item_args) # rubocop:disable Lint/UnusedMethodArgument
      item = current_user.household_timeline_items.find(id)
      # Only giving it points, or new ones: a task that already has them can still be edited, or
      # have them taken off, in a household that's stopped paying
      if item_args[:points] && item_args[:points] != item.points
        require_feature!(:points, household: item.household)
      end
      # Null means leave it as it is, like omitting it
      item_args.delete(:private) if item_args[:private].nil?
      item_args.delete(:time_zone) if item_args[:time_zone].nil?
      item_args.delete(:checklist) if item_args[:checklist].nil?
      take_assignee_ids(item_args, rotating: rotation_user_ids.present?)
      if item_args.key?(:private) && item_args[:private] != item.private? && item.user_id != current_user.id
        raise GraphQL::ExecutionError, "Only the person who added this task can change who sees it"
      end

      TimelineItem.transaction do
        if rotation_user_ids.nil?
          item.update!(**item_args)
        elsif rotation_user_ids.empty?
          # Stopped first, so it can then be assigned to anyone (or no one)
          item.rotate_between!([])
          item.update!(**item_args)
        else
          # The rotation assigns whoever goes first, so that's set with it
          start = item_args.delete(:assignee_id)
          item.update!(**item_args)
          item.rotate_between!(rotation_user_ids, start:)
        end
      end
      item
    end

    # Several people, or one (assigneeId), but not both. Taking turns, it's one person at a time,
    # so assigneeIds can't go with rotationUserIds. Null assigneeIds is left out, keeping them.
    def take_assignee_ids(item_args, rotating:)
      ids = item_args.delete(:assignee_ids)
      return if ids.nil?

      if rotating
        raise GraphQL::ExecutionError, "A task that takes turns is assigned to one person at a time; use assigneeId for who goes first"
      end
      raise GraphQL::ExecutionError, "Give assigneeIds or assigneeId, not both" if item_args.key?(:assignee_id)

      item_args[:assignee_ids] = ids
    end

    def delete_timeline_item(id:)
      current_user.household_timeline_items.find(id).destroy!
      true
    end

    # Omitted, nextDueAt isn't checked (older apps don't send it); null means they saw none
    def complete_timeline_item(id:, **seen)
      item = current_user.household_timeline_items.find(id)
      # A kid says they've done it: marking it done is checking it, so it's theirs (and so are its points)
      if (submission = item.task_submissions.pending.first)
        submission.approve!(by: current_user)
        return item.reload
      end

      item.complete!(by: current_user, **seen_due(seen))
      item
    rescue TaskSubmission::CannotReview => e
      raise GraphQL::ExecutionError, e.message
    rescue TimelineItem::ChangedSince => e
      raise GraphQL::ExecutionError, e.message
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
      item.snooze!(to: snoozed_until, by: current_user)
      # Snoozed again and again, it may be time to offer a change on the spot (item.suggestion). The
      # snooze is saved by now, so a failure here is reported, never returned as the snooze's.
      Suggestions.safely(timeline_item_id: item.id) { Suggestions::OnTheSpot.check!(item, current_user) }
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

    def skip_timeline_item(id:, **seen)
      item = current_user.household_timeline_items.find(id)
      item.skip!(by: current_user, **seen_due(seen))
      Suggestions.safely(timeline_item_id: item.id) { Suggestions::OnTheSpot.check!(item, current_user) }
      item
    rescue TimelineItem::CannotSkip, TimelineItem::ChangedSince => e
      raise GraphQL::ExecutionError, e.message
    end

    def seen_due(args) = args.key?(:next_due_at) ? { was_due: args[:next_due_at] } : {}

    def set_timeline_item_reminders_muted(id:, muted:)
      item = current_user.household_timeline_items.find(id)
      current_user.mute_reminders_for!(item, muted:)
      item
    end

    def undo_skip_timeline_item(id:, skipped_until:, next_due_at:)
      item = current_user.household_timeline_items.find(id)
      item.undo_skip!(skipped_until:, next_due_at:)
      item
    rescue TimelineItem::ChangedSince => e
      raise GraphQL::ExecutionError, e.message
    end
  end
end
