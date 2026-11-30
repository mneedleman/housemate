module Types
  class NewOwnerInput < BaseInputObject
    description "Who takes over a household from someone deleting their account"
    argument :household_id, ID, required: true
    argument :user_id, ID, required: true
  end
end
