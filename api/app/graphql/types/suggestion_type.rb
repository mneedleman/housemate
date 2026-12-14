module Types
  class SuggestionType < BaseObject
    description "A change offered to you, so a task or a setting fits how you get on. Only ever yours."

    field :id, ID, null: false
    field :kind, String, null: false, description: "Which pattern it's based on, e.g. repeat_less_often"
    field :title, String, null: false, description: "The question, e.g. “Repeat “Bins” every 2 weeks?”"
    field :detail, String, null: false, description: "What it's based on"
    field :action_label, String, null: false, method: :action, description: "The label for the button that applies it"
    field :applied_message, String, null: false, method: :applied, description: "What to say once it's applied"
    field :status, String, null: false,
      description: "pending, applied, dismissed (not now), declined (don't suggest this), undone or expired"
    field :undoable, Boolean, null: false, method: :undoable?,
      description: "Whether undoSuggestion can take it back once applied. Turning on push is undone on the device."
    field :turns_on_push, Boolean, null: false,
      description: "Applying it means turning on push notifications on this device first, then calling applySuggestion"
    field :household_id, ID, null: false
    field :timeline_item, "Types::TimelineItemType", description: "The task it's about, if it's about one"

    def turns_on_push = object.change.key?("push")

    def timeline_item = Suggestions::Change.task_of(object)
  end
end
