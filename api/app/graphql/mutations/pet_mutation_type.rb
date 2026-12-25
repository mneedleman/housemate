module Mutations
  module PetMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :create_pet, Types::PetType, null: false,
        description: "Adds a pet to your current household." do
        argument :name, String
        argument :species, Types::SpeciesEnum
        with_options required: false do
          argument :breed, String
          argument :birthday, GraphQL::Types::ISO8601Date
          argument :weight, String
          argument :allergies, String
          argument :microchip, String
        end
      end

      authed_field :edit_pet, Types::PetType, null: false,
        description: "Any member of the pet's household can do this. Only the arguments given change; " \
                     "a list given replaces that whole list." do
        argument :id, GraphQL::Types::ID
        with_options required: false do
          argument :name, String
          argument :species, Types::SpeciesEnum
          argument :breed, String
          argument :birthday, GraphQL::Types::ISO8601Date
          argument :weight, String
          argument :allergies, String
          argument :microchip, String
          argument :feeding, [ Types::FeedingEntryInput ]
          argument :medications, [ Types::MedicationEntryInput ]
          argument :routine, [ Types::RoutineEntryInput ]
          argument :contacts, [ Types::ContactEntryInput ]
          argument :supplies, [ Types::SupplyEntryInput ]
          argument :notes, [ String ]
        end
      end

      authed_field :delete_pet, GraphQL::Types::Boolean, null: false,
        description: "Removes a pet and its care info for good. Any member of its household can do this." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :create_care_trip, Types::CareTripType, null: false,
        description: "Plans a trip in your current household, with who's looking after which pets." do
        argument :sitter_name, String
        argument :starts_on, GraphQL::Types::ISO8601Date
        argument :ends_on, GraphQL::Types::ISO8601Date
        argument :pet_ids, [ GraphQL::Types::ID ]
        with_options required: false do
          argument :child_ids, [ GraphQL::Types::ID ], description: "Kids a babysitter is looking after"
          argument :sitter_phone, String
          argument :message, String
        end
      end

      authed_field :edit_care_trip, Types::CareTripType, null: false,
        description: "Any member of the trip's household can do this. Only the arguments given change." do
        argument :id, GraphQL::Types::ID
        with_options required: false do
          argument :sitter_name, String
          argument :starts_on, GraphQL::Types::ISO8601Date
          argument :ends_on, GraphQL::Types::ISO8601Date
          argument :pet_ids, [ GraphQL::Types::ID ]
          argument :child_ids, [ GraphQL::Types::ID ]
          argument :sitter_phone, String
          argument :message, String
        end
      end

      authed_field :end_care_trip, GraphQL::Types::Boolean, null: false,
        description: "Ends (or cancels) a trip. Its care sheet link stops working." do
        argument :id, GraphQL::Types::ID
      end
    end

    def create_pet(**pet_args)
      Pet.create!(**pet_args, user: current_user, household: current_user.household)
    end

    def edit_pet(id:, **pet_args)
      pet = current_user.household_pets.find(id)
      # Input objects to plain hashes for the JSON columns (notes is already a list of strings)
      Pet::LISTS.each_key { |list| pet_args[list] = pet_args[list].map(&:to_h) if pet_args[list] }

      pet.update!(**pet_args)
      pet
    end

    def delete_pet(id:)
      current_user.household_pets.find(id).destroy!
      true
    end

    def create_care_trip(pet_ids:, child_ids: [], **trip_args)
      household = current_user.household
      raise GraphQL::ExecutionError, "Choose at least one pet or kid" if pet_ids.empty? && child_ids.empty?

      require_feature!(:care_sheet_links, household:)

      CareTrip.create!(**trip_args, pets: household.pets.where(id: pet_ids), children: household.kids.where(id: child_ids),
        user: current_user, household:)
    end

    def edit_care_trip(id:, pet_ids: nil, child_ids: nil, **trip_args)
      trip = current_user.household_care_trips.find(id)
      # Ending it (endCareTrip) stays free, so a household that's stopped paying can still cancel one
      require_feature!(:care_sheet_links, household: trip.household)
      trip_args[:pets] = trip.household.pets.where(id: pet_ids).to_a if pet_ids
      trip_args[:children] = trip.household.kids.where(id: child_ids).to_a if child_ids
      # So a change to the pets or kids alone is still saved, and broadcast, as a change to the trip
      trip_args[:updated_at] = Time.current if pet_ids || child_ids

      trip.update!(**trip_args)
      trip
    end

    def end_care_trip(id:)
      current_user.household_care_trips.find(id).destroy!
      true
    end
  end
end
