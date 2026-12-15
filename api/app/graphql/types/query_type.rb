# frozen_string_literal: true

module Types
  class QueryType < Types::BaseObject
    include Queries::UserQueryType
    include Queries::TimelineQueryType
    include Queries::LeftoverQueryType
    include Queries::PetQueryType
    include Queries::HouseholdQueryType
    include Queries::InvitationQueryType
    include Queries::NotificationQueryType
    include Queries::RecoveryBinQueryType
    include Queries::SuggestionQueryType
    include Queries::TaskTemplateQueryType
    include Queries::ScheduleQueryType
    include Queries::PauseQueryType
    include Queries::HistoryQueryType
    include Queries::ShoppingQueryType

    field :test_field, String, null: false, description: "An example field added by the generator"

    def test_field
      context[:current_user]&.email || "No current user"
    end
  end
end
