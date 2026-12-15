module Suggestions
  # Everything the rules look at for one person: their tasks across their households, each task's
  # recent history (Stats), and what they've already been offered. Loaded once per person.
  class Context
    attr_reader :user, :now, :last_seen_at

    # last_seen_at: when they were last in the app before now (coming back, it's already been
    # updated for this visit)
    def initialize(user, now: Time.current, last_seen_at: user.last_seen_at)
      @user = user
      @now = now
      @last_seen_at = last_seen_at
    end

    def window_start = now - WINDOW

    # Every task they can see that's still to do
    def items
      @items ||= user.household_timeline_items.open.includes(:household, :rotation).order(:id).to_a
    end

    # The ones that are theirs: assigned to them, or assigned to nobody and mostly looked after by
    # them (or, if nobody's touched it, added by them). Changes to a task nobody's assigned go to
    # one person, not the whole household.
    def my_items = @my_items ||= items.select { |item| mine?(item) }

    def mine?(item)
      return item.assignee_ids.include?(user.id) if item.assignee_ids.any?

      (stats(item).main_actor_id || item.user_id) == user.id
    end

    def stats(item)
      (@stats ||= {})[item.id] ||= Stats.new(item, instances[item.id] || [])
    end

    # Their tasks that went at least `by` overdue recently: done that late, or overdue that long now
    def late_items(by)
      my_items.select do |item|
        stats(item).late_count(by).positive? || (!item.one_off? && item.next_due_at && item.next_due_at < now - by)
      end
    end

    # Everything they've done themselves recently, any task
    def my_completions
      @my_completions ||= TimelineItemInstance.completions.where(user:).happened(window_start..now).to_a
    end

    def member_ids(household)
      (@member_ids ||= {})[household.id] ||= household.users.ids
    end

    # How housemates are named in suggestions: their first name, or email without one
    def name_of(user_id)
      (@names ||= {})[user_id] ||= User.find_by(id: user_id)&.then { |member| member.name.to_s.split.first || member.email }
    end

    # How many days they've been away, if they've been away long enough to count (AWAY_FOR)
    def away_days
      ((now - last_seen_at) / 1.day).floor if last_seen_at && last_seen_at < now - AWAY_FOR
    end

    # Whether they'd rather not see this: they've turned the kind down for good or often enough,
    # or the same suggestion about the same task was offered recently
    def suppressed?(candidate)
      declined_kinds.include?(candidate.kind) ||
        dismissals.fetch(candidate.kind, 0) >= DISMISSALS_TO_STOP ||
        recent_offers.any? do |kind, item_id, updated_at|
          kind == candidate.kind && item_id == candidate.item&.id && updated_at >= now - (Generator.rule(kind)&.quiet_for || QUIET_FOR)
        end
    end

    # How things looked when a suggestion was made, stored with it (Suggestion#features) for
    # reading its outcome against later. The same keys for every kind, so they can be compared
    # across kinds; the task's numbers only when it's about a task.
    def features(candidate)
      household = candidate.household
      values = {
        "mode" => Suggestions.mode,
        "days_using" => ((now - user.created_at) / 1.day).floor,
        "household_size" => household ? member_ids(household).size : nil,
        "my_tasks" => my_items.size,
        "late_tasks" => late_items(1.day).size,
        "push" => user.push_subscriptions.exists?,
        "away_days" => away_days
      }
      return values unless (item = candidate.item)

      stats = stats(item)
      values.merge(
        "actions" => stats.actions,
        "completions" => stats.completions.size,
        "put_off_share" => stats.put_off_share.round(3),
        "snooze_share" => stats.snooze_share.round(3),
        "late_share" => stats.late_share(1.day).round(3),
        "median_gap_days" => stats.median_gap_days&.round(2),
        "assignees" => item.assignee_ids.size,
        "rotating" => item.rotation.present?
      )
    end

    private

    def instances
      @instances ||= TimelineItemInstance.where(timeline_item_id: items.map(&:id)).happened(window_start..now)
        .order(:created_at).group_by(&:timeline_item_id)
    end

    def declined_kinds = @declined_kinds ||= user.suggestions.where(status: "declined").distinct.pluck(:kind)

    def dismissals = @dismissals ||= user.suggestions.where(status: "dismissed").group(:kind).count

    # Pending ones count however old they are
    def recent_offers
      @recent_offers ||= user.suggestions.pluck(:kind, :timeline_item_id, :status, :updated_at)
        .map { |kind, item_id, status, updated_at| [ kind, item_id, status == "pending" ? now : updated_at ] }
    end
  end
end
