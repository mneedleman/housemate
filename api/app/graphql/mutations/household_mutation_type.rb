module Mutations
  module HouseholdMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :edit_household, Types::HouseholdType do
        argument :name, String, required: true
      end

      authed_field :set_household, Types::HouseholdType do
        argument :id, GraphQL::Types::ID, required: true
      end

      authed_field :set_household_reminders_muted, Types::HouseholdType,
        description: "Turns the current user's reminders and overdue notices for one household off (muted) or on" do
        argument :id, GraphQL::Types::ID, required: true
        argument :muted, GraphQL::Types::Boolean, required: true
      end

      authed_field :create_household, Types::HouseholdType do
        argument :name, String, required: true
        argument :make_current, GraphQL::Types::Boolean, required: false, default_value: false,
          description: "Also switch the current user to the new household"
      end

      authed_field :delete_household, GraphQL::Types::Boolean do
        argument :id, GraphQL::Types::ID, required: true
      end

      authed_field :leave_household, GraphQL::Types::Boolean,
        description: "Leaves a household. The owner must hand it to another member first, with new_owner_id. " \
          "The last member leaving deletes it, with its tasks and leftovers." do
        argument :id, GraphQL::Types::ID, required: true
        argument :new_owner_id, GraphQL::Types::ID, required: false,
          description: "Required when the owner leaves and other members remain; ignored otherwise"
      end

      authed_field :remove_user_from_household, GraphQL::Types::Boolean do
        argument :id, GraphQL::Types::ID, required: true
        argument :user_id, GraphQL::Types::ID, required: true
        argument :assigned_tasks, Types::AssignedTasksEnum, required: false, default_value: "unassign",
          description: "What to do with the tasks they're assigned in this household"
      end
    end

    # Renames the current household. Owner only, like the other household settings.
    def edit_household(name:)
      return unless (household = current_user.household)
      raise GraphQL::ExecutionError, "Only the household's owner can rename it" unless household.owned_by?(current_user)

      household.update!(name: name.strip)
      household
    end

    def set_household(id:)
      return unless (household = current_user.households.find(id))

      current_user.update(household: household)

      household
    end

    def set_household_reminders_muted(id:, muted:)
      household = current_user.households.find(id)
      current_user.household_memberships.where(household:).update_all(reminders_muted: muted)
      household
    end

    # Locks them while it checks their plan's household limit, so two at once can't both get in
    def create_household(name:, make_current:)
      current_user.with_lock do
        Plans::HouseholdLimit.new(current_user).check!
        household = Household.create!(name: name.strip, owner: current_user, users: [ current_user ])
        current_user.update!(household: household) if make_current
        household
      end
    end

    # Owner only. See destroy_household!
    def delete_household(id:)
      household = current_user.households.find(id)
      raise GraphQL::ExecutionError, "Only the household's owner can delete it" unless household.owned_by?(current_user)

      destroy_household!(household)
      true
    end

    def leave_household(id:, new_owner_id: nil)
      household = current_user.households.find(id)
      # Kids don't count: they can't sign in to use it, or own it
      others = household.adults.where.not(id: current_user.id)

      # The last grown-up out: nobody is left to use it, so it goes, like deleting it
      if others.none?
        destroy_household!(household)
        return true
      end

      Household.transaction do
        made_owner = household.owned_by?(current_user)
        if made_owner
          new_owner = new_owner_id && others.find_by(id: new_owner_id) or
            raise GraphQL::ExecutionError, "Choose a new owner from the other members before leaving"
          household.update!(owner: new_owner)
        end

        # Counted first: leaving unassigns them (see Household), except from tasks that take turns,
        # which pass to whoever's next. Tasks shared with others stay with them, so aren't counted.
        unassigned_tasks = household.timeline_items.assigned_to(current_user).where.missing(:rotation)
          .where("cardinality(timeline_items.assignee_ids) = 1").count
        Notification.member_left!(household:, member: current_user, unassigned_tasks:, made_owner:)
        household.users.delete(current_user)
        current_user.update!(household: current_user.households.order(:id).first) if current_user.household_id == household.id
      end
      HouseholdChannel.changed(household.id, "households")
      true
    end


    def remove_user_from_household(id:, user_id:, assigned_tasks:)
      return unless (household = current_user.households.find(id))
      raise GraphQL::ExecutionError, "Only the household's owner can remove members" unless household.owned_by?(current_user)

      user = household.users.find(user_id)
      raise GraphQL::ExecutionError, "The owner can't be removed" if household.owned_by?(user)

      # A kid in no other household is deleted (User#leave_household_as_child!)
      if user.child?
        user.leave_household_as_child!(household)
        HouseholdChannel.changed(household.id, "households")
        return true
      end

      Household.transaction do
        # Otherwise removing them unassigns their tasks (see Household). Tasks that take turns
        # pass to whoever's next instead.
        # The owner takes their place, alongside anyone else on it.
        if assigned_tasks == "assign_to_owner"
          household.timeline_items.assigned_to(user).where.missing(:rotation).find_each do |item|
            item.update!(assignee_ids: item.assignee_ids.map { |id| id == user.id ? household.owner_id : id })
          end
        end
        household.users.delete(user)
        user.update!(household: user.households.order(:id).first) if user.household_id == household.id
      end
      UserChannel.removed_from(user, household)
      HouseholdChannel.changed(household.id, "households")
      true
    end

    private

    # Deletes the household with its tasks and leftovers. Anyone who had it as their current
    # household is moved to another household they belong to (or none).
    def destroy_household!(household)
      Household.transaction do
        affected = household.current_users.to_a
        household.destroy!
        affected.each { |user| user.update!(household: user.households.order(:id).first) }
      end
    end
  end
end
