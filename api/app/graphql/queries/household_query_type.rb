module Queries
  module HouseholdQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :households, [ Types::HouseholdType ]
    end

    def households
      current_user.households
    end
  end
end
