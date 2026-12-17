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
    include Queries::ChildQueryType
  end
end
