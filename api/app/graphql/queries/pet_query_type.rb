module Queries
  module PetQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :pets, [ Types::PetType, null: false ], null: false,
        description: "One household's pets: the current one unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false,
          description: "A household you belong to; any other id returns an empty list"
      end

      authed_field :pet, Types::PetType, null: false do
        argument :id, GraphQL::Types::ID
      end

      authed_field :care_trip, Types::CareTripType, null: true,
        description: "The household's trip that's under way, or else the next one: the current household unless householdId is given." do
        argument :household_id, GraphQL::Types::ID, required: false
      end

      field :care_sheet, Types::CareSheetType, null: true,
        description: "A trip's care sheet, by the token from its link. No login needed. Null once the link has expired." do
        argument :token, String
      end
    end

    def pets(household_id: nil)
      household = pet_household(household_id)
      household ? household.pets.order(:name) : []
    end

    def pet(id:)
      current_user.household_pets.find(id)
    end

    def care_trip(household_id: nil)
      pet_household(household_id)&.care_trips&.current&.order(:starts_on)&.first
    end

    def care_sheet(token:)
      CareTrip.find_by_share_token(token)
    end

    private

    # Scoped through current_user.households, so you only see households you're in
    def pet_household(household_id)
      household_id ? current_user.households.find_by(id: household_id) : current_user.household
    end
  end
end
