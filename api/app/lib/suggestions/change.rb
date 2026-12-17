module Suggestions
  # What a suggestion changes (Suggestion#change), applied and undone through the same model
  # methods as making the change by hand, so the rules for each live in one place. One of:
  #
  #   { "task" => { "schedule" => { "every" => 2, "unit" => "weeks" } } }     the task's attributes
  #   { "rotation" => { "user_ids" => [1, 2], "start" => 1 } }                  take turns at the task
  #   { "user" => { "notification_hour" => 17 } }                               their settings
  #   { "membership" => { "reminders_muted" => false } }                        their household's reminders
  #   { "push" => true }                                  push on this device (the app does it; see below)
  #   { "skip" => [{ "id" => 1, "next_due_at" => "..." }] }                     skip these overdue tasks
  #
  # Suggestion#previous holds the same things as they were when it was offered: it's applied only
  # while they still are, so nobody's change in between is overwritten, and undoing puts them back.
  module Change
    class NotApplicable < StandardError; end

    module_function

    # How the things `change` touches are now
    def snapshot(user:, household:, item:, change:)
      change.each_with_object({}) do |(key, value), current|
        case key
        when "task"
          current["task"] = value.keys.index_with { |attribute| json(item.public_send(attribute)) }
            .merge("next_due_at" => json(item.next_due_at))
        when "rotation"
          current["rotation"] = { "user_ids" => item.rotation&.user_ids, "assignee_ids" => item.assignee_ids }
        when "user"
          current["user"] = value.keys.index_with { |setting| user.public_send(setting) }
        when "membership"
          current["membership"] = { "reminders_muted" => muted?(user, household) }
        when "push"
          current["push"] = user.push_enabled?
        when "skip"
          current["skip"] = value
        end
      end
    end

    # Whether it can still be applied: its task is still there and still as it was
    def applicable?(suggestion, now: Time.current)
      item = task_of(suggestion)
      return false if suggestion.timeline_item_id && item.nil?
      return overdue_to_skip(suggestion, now:).any? if suggestion.change.key?("skip")
      return !suggestion.user.push_enabled? if suggestion.change.key?("push")

      unchanged?(suggestion, item)
    end

    def apply!(suggestion, now: Time.current)
      # The device turns push on itself before applying it (Types::SuggestionType#turns_on_push), so
      # by now it has a subscription: that's what makes it applied, not what makes it out of date
      if suggestion.change.key?("push")
        return if suggestion.user.push_enabled?

        raise NotApplicable, "Push notifications aren't on for this device yet"
      end
      raise NotApplicable, "That task isn't there anymore" if suggestion.timeline_item_id && task_of(suggestion).nil?
      raise NotApplicable, "That's changed since it was suggested" unless applicable?(suggestion, now:)

      user, item = suggestion.user, task_of(suggestion)
      ActiveRecord::Base.transaction do
        suggestion.change.to_a.each do |key, value|
          case key
          when "task" then item.update!(value)
          when "rotation" then item.rotate_between!(value["user_ids"], start: value["start"])
          when "user" then user.update!(value)
          when "membership" then set_muted(user, suggestion.household, value["reminders_muted"])
          # Noted with the change, for undoing
          when "skip" then suggestion.change["skipped"] = skip_overdue!(suggestion, now:)
          end
        end
      end
    rescue ActiveRecord::RecordInvalid => e
      raise NotApplicable, e.record.errors.full_messages.to_sentence
    rescue TimelineItem::CannotSkip => e
      raise NotApplicable, e.message
    end

    # Puts back how things were. Refused once the task has been done, skipped or snoozed since, or
    # anything it changed has been changed again, so nobody's change is lost.
    def revert!(suggestion)
      user, item = suggestion.user, task_of(suggestion)
      raise NotApplicable, "That task isn't there anymore" if suggestion.timeline_item_id && item.nil?
      acted_on_since = item && item.timeline_item_instances.where("created_at > ?", suggestion.acted_at).exists?
      raise NotApplicable, "It's been changed again since" if acted_on_since || !still_applied?(suggestion, item)

      ActiveRecord::Base.transaction do
        suggestion.previous.each do |key, value|
          case key
          when "task" then restore_task!(item, value)
          when "rotation" then restore_rotation!(item, value)
          when "user" then user.update!(value)
          when "membership" then set_muted(user, suggestion.household, value["reminders_muted"])
          when "skip" then unskip!(suggestion)
          end
        end
      end
    end

    def task_of(suggestion)
      suggestion.timeline_item_id && suggestion.user.household_timeline_items.find_by(id: suggestion.timeline_item_id)
    end

    def json(value) = Rule.json(value)

    def muted?(user, household)
      user.household_memberships.where(household:, reminders_muted: true).exists?
    end

    def set_muted(user, household, muted)
      user.household_memberships.where(household:).update_all(reminders_muted: muted)
    end

    # Everything it touches is as it was when it was offered (a task's due date aside: completing
    # it doesn't stop a change to how often it repeats from applying)
    def unchanged?(suggestion, item)
      now = snapshot(user: suggestion.user, household: suggestion.household, item:, change: suggestion.change)
      suggestion.previous.all? do |key, value|
        key == "task" ? value.except("next_due_at") == now["task"].except("next_due_at") : value == now[key]
      end
    end

    # Everything it touches is as applying it left it
    def still_applied?(suggestion, item)
      suggestion.change.all? do |key, value|
        case key
        when "task" then value.all? { |attribute, set| json(item.public_send(attribute)) == set }
        when "rotation" then item.rotation&.user_ids == value["user_ids"]
        when "user" then value.all? { |setting, set| suggestion.user.public_send(setting) == set }
        when "membership" then muted?(suggestion.user, suggestion.household) == value["reminders_muted"]
        # Skips are checked one task at a time as they're put back (unskip!)
        else true
        end
      end
    end

    # The tasks it offered to skip that are still overdue at the same due date
    def overdue_to_skip(suggestion, now:)
      suggestion.change["skip"].filter_map do |entry|
        item = suggestion.user.household_timeline_items.find_by(id: entry["id"])
        item if item&.next_due_at && json(item.next_due_at) == entry["next_due_at"] && item.next_due_at < now
      end
    end

    # Skips each one still overdue, and notes where each moved from and to, for undoing. One
    # that's moved on meanwhile (someone's just done or skipped it) is left alone.
    def skip_overdue!(suggestion, now:)
      overdue_to_skip(suggestion, now:).filter_map do |item|
        from = item.next_due_at
        item.skip!(now:, by: suggestion.user, was_due: from)
        { "id" => item.id, "from" => json(from), "to" => json(item.next_due_at) }
      rescue TimelineItem::ChangedSince
        next
      end
    end

    # Each one that hasn't moved on since goes back to its old due date; the rest are left alone
    def unskip!(suggestion)
      suggestion.change.fetch("skipped", []).each do |entry|
        item = suggestion.user.household_timeline_items.find_by(id: entry["id"])
        item&.undo_skip!(skipped_until: Time.zone.parse(entry["to"]), next_due_at: Time.zone.parse(entry["from"]))
      rescue TimelineItem::ChangedSince
        next
      end
    end

    # The attributes first (which may reschedule it), then its due date as it was
    def restore_task!(item, previous)
      due = previous["next_due_at"] && Time.zone.parse(previous["next_due_at"])
      item.update!(previous.except("next_due_at"))
      item.update!(next_due_at: due) if item.next_due_at != due
    end

    def restore_rotation!(item, previous)
      if previous["user_ids"]
        item.rotate_between!(previous["user_ids"], start: previous["assignee_ids"].first)
      else
        item.rotate_between!([])
        item.update!(assignee_ids: previous["assignee_ids"])
      end
    end
  end
end
