module Types
  class HouseholdType < BaseObject
    field :id, ID, null: false
    field :name, String, null: false
    field :users, [ Types::UserType ]
    field :owner, Types::UserType
    field :is_owner, Boolean, null: false, description: "Whether the current user owns this household"

    field :my_private_task_count, Integer, null: false,
      description: "How many private tasks you have here; they're deleted if you leave"
    field :pending_invitations, [ Types::InvitationType ], description: "Owner only; null for other members"

    def is_owner
      object.owned_by?(current_user)
    end

    def my_private_task_count
      object.timeline_items.where(user: current_user, private: true).count
    end

    def pending_invitations
      return unless object.owned_by?(current_user)

      object.invitations.pending.includes(:inviter).order(:created_at)
    end
  end
end
