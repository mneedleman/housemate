module Types
  class TaskSubmissionStatusEnum < BaseEnum
    value "pending", "Waiting for a grown-up to check it"
    value "approved", "Checked: the task was marked done"
    value "returned", "Sent back: not done yet"
    value "withdrawn", "Taken back, or the task changed before it was checked"
  end
end
