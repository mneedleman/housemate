module Types
  class PauseType < BaseObject
    description "Time away: while it lasts, the tasks it covers aren't due and send no reminders"

    field :id, GraphQL::Types::ID, null: false
    field :starts_on, GraphQL::Types::ISO8601Date, null: false
    field :ends_on, GraphQL::Types::ISO8601Date, null: false, description: "The last day away; tasks are due again the day after"
    field :household, HouseholdType, description: "For a whole household; null for one person's pause"
    field :user, UserType, description: "Whose pause it is, for one person; null for a household's"
    field :can_edit, Boolean, null: false,
      description: "Whether you can change or end it: your own, or one for a household you're in"

    def can_edit = object.editable_by?(context[:current_user])
  end
end
