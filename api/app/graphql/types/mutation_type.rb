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
    include Mutations::ChildMutationType
    include Mutations::AdminMutationType
  end
end
