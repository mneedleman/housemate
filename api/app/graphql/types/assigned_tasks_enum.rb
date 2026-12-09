module Types
  class AssignedTasksEnum < Types::BaseEnum
    description "What happens to a removed member's tasks in that household"
    value "unassign", "Leave them for anyone"
    value "assign_to_owner", "Give them to the household's owner (in their place, where others share them)"
  end
end
