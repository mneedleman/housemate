module Sources
  # Each task's submissions that could still be shown on it (waiting, or recently sent back), in one
  # query for a whole list of tasks
  class TaskSubmissions < GraphQL::Dataloader::Source
    def fetch(item_ids)
      found = TaskSubmission.where(timeline_item_id: item_ids)
        .where(status: "pending").or(TaskSubmission.where(timeline_item_id: item_ids, status: "returned", reviewed_at: 60.days.ago..))
        .includes(:child, :reviewed_by)
        .group_by(&:timeline_item_id)
      item_ids.map { |id| found.fetch(id, []) }
    end
  end
end
