module Mutations
  module SuggestionMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :apply_suggestion, Types::SuggestionType, null: false,
        description: "Makes the change a suggestion offers, with the same checks as making it by hand. Refused, " \
          "and the suggestion taken back, if what it changes has changed since it was offered." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :dismiss_suggestion, GraphQL::Types::Boolean, null: false,
        description: "Turns a suggestion down: not now, or (forever) don't suggest this kind again" do
        argument :id, GraphQL::Types::ID
        argument :forever, GraphQL::Types::Boolean, required: false, default_value: false
      end

      authed_field :mark_suggestion_shown, GraphQL::Types::Boolean, null: false,
        description: "Notes that a suggestion is on screen, in the timeline's card or a toast. Only the first time " \
          "counts (what deploy/report.sql counts as seen), so calling it again is harmless." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :undo_suggestion, Types::SuggestionType, null: false,
        description: "Takes back an applied suggestion, putting things back as they were. Refused once what it " \
          "changed has changed again (or its task has been done, skipped or snoozed) since." do
        argument :id, GraphQL::Types::ID
      end
    end

    # Only ever your own: scoped through current_user, so other ids are "Not found". Refused as out
    # of date, Suggestion#apply! has already taken it back.
    def apply_suggestion(id:)
      suggestion = current_user.suggestions.find(id)
      suggestion.apply!
      suggestion
    rescue Suggestions::Change::NotApplicable, Suggestion::NotPending => e
      raise GraphQL::ExecutionError, e.message
    end

    def dismiss_suggestion(id:, forever:)
      current_user.suggestions.find(id).dismiss!(forever:)
      true
    rescue Suggestion::NotPending => e
      raise GraphQL::ExecutionError, e.message
    end

    def mark_suggestion_shown(id:)
      current_user.suggestions.find(id).shown!
      true
    end

    def undo_suggestion(id:)
      suggestion = current_user.suggestions.find(id)
      suggestion.undo!
      suggestion
    rescue Suggestions::Change::NotApplicable, Suggestion::NotPending => e
      raise GraphQL::ExecutionError, e.message
    end
  end
end
