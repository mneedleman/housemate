# Builds a task's history (TimelineItemInstance rows) directly, at given times, for specs about
# suggestions. Include it in a spec that defines `user`.
module TaskHistory
  def done(item, at:, due: at, by: user)
    create(:timeline_item_instance, timeline_item: item, user: by, completed_at: at, scheduled_for: due,
      assignee_ids: item.assignee_ids, created_at: at)
  end

  def snoozed(item, at:, due: at, to: due + 1.day, by: user)
    create(:timeline_item_instance, timeline_item: item, user: by, snoozed_at: at, snoozed_until: to,
      scheduled_for: due, assignee_ids: item.assignee_ids, created_at: at)
  end

  def skipped(item, at:, due: at, by: user)
    create(:timeline_item_instance, timeline_item: item, user: by, skipped_at: at, scheduled_for: due,
      assignee_ids: item.assignee_ids, created_at: at)
  end
end
