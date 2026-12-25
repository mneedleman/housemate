module Types
  class HouseholdType < BaseObject
    field :id, ID, null: false
    field :name, String, null: false
    field :users, [ Types::UserType ]
    field :owner, Types::UserType
    field :is_owner, Boolean, null: false, description: "Whether the current user owns this household"
    field :plan, Types::PlanEnum, null: false,
      description: "The household's plan (Plans). Members get what it includes while they're in it."

    field :my_private_task_count, Integer, null: false,
      description: "How many private tasks you have here; they're deleted if you leave"
    field :reminders_muted, Boolean, null: false,
      description: "Whether the current user has turned off reminders and overdue notices for this household"
    field :pending_invitations, [ Types::InvitationType ], description: "Owner only; null for other members"
    field :point_value_cents, Integer,
      description: "What a kid's point is worth here, in cents, for their allowance; null if points aren't money"
    field :pending_submission_count, Integer, null: false,
      description: "How many tasks kids here say they've done, waiting for a grown-up to check"
    field :disabled_features, [ String ], null: false,
      description: "Features off for you in this household (Features::CATALOG keys); any not listed is on. " \
        "Like currentUser.disabledFeatures, for a household that isn't your current one."

    def is_owner
      object.owned_by?(current_user)
    end

    def plan
      dataloader.with(Sources::HouseholdProducts).load(object.id).include?("plus") ? "plus" : "free"
    end

    # The household's products come in one query for every household listed, and your own once a request
    def disabled_features
      own = context[:own_products] ||= Plans.products_for(user: current_user)
      products = dataloader.with(Sources::HouseholdProducts).load(object.id) | own
      Features.new(user: current_user, household: object, products:).disabled.map(&:to_s)
    end

    def my_private_task_count
      object.timeline_items.where(user: current_user, private: true).count
    end

    def reminders_muted
      current_user.household_memberships.where(household: object, reminders_muted: true).exists?
    end

    def pending_submission_count
      TaskSubmission.pending.where(timeline_item_id: object.timeline_items.select(:id)).count
    end

    def pending_invitations
      return unless object.owned_by?(current_user)

      object.invitations.pending.includes(:inviter).order(:created_at)
    end
  end
end
