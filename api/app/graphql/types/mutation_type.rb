# frozen_string_literal: true

module Types
  class MutationType < Types::BaseObject
    include Mutations::UserMutationType
    include Mutations::TimelineMutationType
    include Mutations::LeftoverMutationType
    include Mutations::PetMutationType
    include Mutations::HouseholdMutationType
    include Mutations::InvitationMutationType
    include Mutations::NotificationMutationType
    include Mutations::RecoveryBinMutationType
    include Mutations::SuggestionMutationType
    include Mutations::TaskTemplateMutationType
    include Mutations::PauseMutationType
    include Mutations::ShoppingMutationType

    field :test_field, String, null: false, description: "An example field added by the generator"

    def test_field
      "Hello World"
    end
  end
end
