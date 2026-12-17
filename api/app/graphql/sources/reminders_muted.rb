module Sources
  # Whether a user has muted reminders for each of a batch of tasks, in one query, so a list of
  # tasks (the timeline) doesn't look each one up on its own
  class RemindersMuted < GraphQL::Dataloader::Source
    def initialize(user)
      @user = user
    end

    def fetch(item_ids)
      muted = @user.task_reminder_mutes.where(timeline_item_id: item_ids).pluck(:timeline_item_id).to_set
      item_ids.map { |id| muted.include?(id) }
    end
  end
end
