module Queries
  module PauseQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :pauses, [ Types::PauseType, null: false ], null: false,
        description: "Pauses that aren't over yet, soonest first: your households', and your own and your housemates'."
    end

    def pauses
      Pause.current.seen_in(current_user.households.select(:id)).includes(:household, :user).order(:starts_on, :id)
    end
  end
end
