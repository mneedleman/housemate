module Queries
  module SuggestionQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :suggestion, Types::SuggestionType,
        description: "The suggestion to show you now, if there is one: the best one still waiting for an answer. " \
          "Null while suggestions are turned off (in your settings, or on the server)."
    end

    def suggestion
      return unless Suggestions.shown? && current_user.suggestions_enabled?

      Suggestion.next_for(current_user)
    end
  end
end
