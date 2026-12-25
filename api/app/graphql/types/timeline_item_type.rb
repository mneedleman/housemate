module Types
  class TimelineItemType < BaseObject
    field :id, ID, null: false
    field :title, String, null: false
    field :body, String
    field :next_due_at, GraphQL::Types::ISO8601DateTime
    field :last_completed_at, GraphQL::Types::ISO8601DateTime
    field :schedule, Types::ScheduleType, description: "How it repeats; null for a one-off"
    field :repeat_label, String, null: false,
      description: "How it repeats, in words: \"Every Mon, Thu\", \"Monthly on the 1st\", \"2 weeks after it's done\", or \"One-off\""
    field :one_off, Boolean, null: false, method: :one_off?, description: "Doesn't repeat: done once (no schedule)"
    field :done, Boolean, null: false, method: :done?,
      description: "A one-off that's been done. It's left off the timeline; undoing the completion brings it back."
    field :due_time, String, deprecation_reason: "Tasks no longer have a due time: they're due on a day. Always null; kept " \
      "only so apps loaded before the change keep working."
    field :time_zone, String, description: "The time zone its schedule's set days are in"
    field :household, Types::HouseholdType, null: false
    field :assignees, [ Types::UserType ], null: false,
      description: "The household members responsible for it, in the order they were added; empty if nobody. Only ever one while it rotates."
    field :assignee, Types::UserType, deprecation_reason: "Use assignees: a task can have several",
      description: "The first of its assignees, if any"
    field :private, Boolean, null: false, method: :private?,
      description: "Only the person who added it can see it"
    field :added_by_me, Boolean, null: false, description: "Whether you added it; only you can change who sees it"
    field :deleted_at, GraphQL::Types::ISO8601DateTime, description: "When it went to the recovery bin; null unless it's there"
    field :history, [ Types::HistoryEntryType, null: false ], null: false,
      description: "The times it was done, skipped or snoozed, most recent first" do
      argument :limit, Integer, required: false, default_value: 10, description: "At most 50"
    end
    field :paused_until, GraphQL::Types::ISO8601Date,
      description: "While a pause covers it today: the pause's last day. It isn't due, and sends no reminders, until after."
    field :reminders_muted, Boolean, null: false,
      description: "Whether you've asked not to be reminded about it: no reminders or overdue notices about it go out to you. Only yours; others still hear about it."
    field :rotation, [ Types::UserType ],
      description: "Who takes turns at it, in order; completing it passes it to the next. Null unless it rotates."
    field :checklist, [ String, null: false ], null: false, description: "Steps within it, in order"
    field :checklist_done, [ Integer, null: false ], null: false,
      description: "Which steps are ticked off, by position from 0; cleared each time it's due again"
    field :points, Integer, description: "What doing it earns toward a kid's allowance; null: nothing"
    field :submission, Types::TaskSubmissionType,
      description: "A kid saying they've done it, waiting for a grown-up to check; or else, the last one sent back " \
        "for the time it's due now (so they can see why). Null otherwise."
    field :suggestion, Types::SuggestionType,
      description: "A suggestion for you about this task, waiting for an answer: offered on the spot when it's been " \
        "snoozed or skipped several times in a row. Only in those mutations' responses; null in queries."

    def reminders_muted
      return false unless (user = context[:current_user])

      dataloader.with(Sources::RemindersMuted, user).load(object.id)
    end

    def submission
      dataloader.with(Sources::TaskSubmissions).load(object.id).then do |submissions|
        submissions.find(&:pending?) ||
          submissions.select { |sub| sub.status == "returned" && same_time?(sub.was_due_at, object.next_due_at) }
            .max_by(&:reviewed_at)
      end
    end

    def rotation
      return unless (rotation = object.rotation)

      dataload_all_records(User, rotation.user_ids).compact
    end

    def assignees
      dataload_all_records(User, object.assignee_ids).compact
    end

    def assignee
      object.assignee_id && dataload_record(User, object.assignee_id)
    end

    # Only in a mutation's response: it costs a few queries per task, so in a list (the timeline)
    # it would cost that for every task. A plain list's complexity isn't multiplied by its length,
    # so max_complexity can't limit it; this does. The timeline shows suggestions through the
    # suggestion query instead.
    def suggestion
      return unless context.query.mutation?

      user = context[:current_user]
      return unless user && Suggestions.shown? && user.suggestions_enabled?

      found = user.suggestions.pending.find_by(timeline_item_id: object.id)
      found if found&.applicable?
    end

    def added_by_me
      object.user_id.present? && object.user_id == context[:current_user]&.id
    end

    def paused_until = object.pause_today&.ends_on

    def due_time = nil

    def same_time?(time, other) = time.nil? || other.nil? ? time.nil? && other.nil? : (time - other).abs < 1

    def history(limit: 10)
      object.timeline_item_instances
        .includes(:user)
        .order(Arel.sql("coalesce(completed_at, skipped_at, snoozed_at) DESC"), id: :desc)
        .limit(limit.clamp(1, 50))
        .each { |entry| entry.timeline_item = object }
    end
  end
end
