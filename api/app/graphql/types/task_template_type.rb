module Types
  class TaskTemplateType < BaseObject
    description "A ready-made task, with a sensible repeat already filled in (TaskTemplates)"

    field :id, ID, null: false, description: "Stable: send it to addTaskTemplates"
    field :category, String, null: false, description: "What to group it under, such as \"Kitchen\""
    field :title, String, null: false
    field :schedule, Types::ScheduleType, null: false
    field :body, String, description: "Notes to start the task with, if any"
    field :checklist, [ String, null: false ], null: false, description: "Steps to start the task with, if any"
    field :in_household, Boolean, null: false,
      description: "Whether your current household already has a task with this title (that you can see)"

    def in_household
      # Looked up once per request, not once per template
      titles = context[:current_household_task_titles] ||= current_household_task_titles
      titles.include?(object.title.downcase)
    end

    private

    def current_household_task_titles
      user = context[:current_user]
      return Set.new unless user&.household

      TimelineItem.where(household: user.household).visible_to(user).open
        .pluck(Arel.sql("lower(title)")).to_set
    end
  end
end
