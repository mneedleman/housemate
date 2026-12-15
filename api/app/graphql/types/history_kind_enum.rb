module Types
  class HistoryKindEnum < BaseEnum
    description "What happened when a task was due"

    value "DONE", value: "done", description: "Marked done"
    value "SKIPPED", value: "skipped", description: "Skipped: passed over to the due date after"
    value "SNOOZED", value: "snoozed", description: "Put off to a later date"
  end
end
