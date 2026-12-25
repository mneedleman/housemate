module Mutations
  module ChildMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :add_child, Types::ChildType, null: false,
        description: "Adds a kid to your current household, with you as one of their parents. Kids don't get an " \
          "account: they can be given tasks and take turns, and tick off their tasks on a parent's device." do
        argument :name, String
        with_options required: false do
          argument :birthday, GraphQL::Types::ISO8601Date
          argument :needs_approval, GraphQL::Types::Boolean, default_value: true,
            description: "Whether tasks they tick off wait for a grown-up to check them"
          argument :guardian_ids, [ GraphQL::Types::ID ],
            description: "Other grown-ups in the household who are also their parents"
        end
      end

      authed_field :edit_child, Types::ChildType, null: false,
        description: "Changes a kid's profile. Only their parents can. Only the arguments given change; a list " \
          "given replaces that whole list." do
        argument :id, GraphQL::Types::ID
        with_options required: false do
          argument :name, String
          argument :birthday, GraphQL::Types::ISO8601Date
          argument :allergies, String
          argument :needs_approval, GraphQL::Types::Boolean
          argument :medications, [ Types::MedicationEntryInput ]
          argument :routine, [ Types::RoutineEntryInput ]
          argument :contacts, [ Types::ContactEntryInput ]
          argument :school, [ Types::SchoolEntryInput ]
          argument :notes, [ String ]
        end
      end

      authed_field :set_child_guardian, Types::ChildType, null: false,
        description: "Makes a grown-up in one of the kid's households one of their parents, or no longer one. " \
          "Only their parents can, and a kid always keeps at least one." do
        argument :id, GraphQL::Types::ID
        argument :user_id, GraphQL::Types::ID
        argument :guardian, GraphQL::Types::Boolean
      end

      authed_field :remove_child, GraphQL::Types::Boolean, null: false,
        description: "Takes a kid out of a household (their parents or its owner can). A kid in no other " \
          "household is deleted, with their profile; what they did stays in tasks' history." do
        argument :id, GraphQL::Types::ID
        argument :household_id, GraphQL::Types::ID
      end

      authed_field :create_child_link, Types::ChildLinkType, null: false,
        description: "A code for adding a kid to another household (useChildLink), say their other parent's. " \
          "Only their parents can make one. It works once, for #{ChildLink::EXPIRES_IN.inspect}." do
        argument :id, GraphQL::Types::ID
      end

      authed_field :use_child_link, Types::ChildType, null: false,
        description: "Adds the kid a code is for to your current household, and makes you one of their parents." do
        argument :code, String
      end

      authed_field :set_child_custody, Types::ChildType, null: false,
        description: "Sets when a kid who splits their time between households is in one of them; null: always. " \
          "Their tasks there aren't due while they're away, and their turns pass to the next person. " \
          "Only their parents in that household can." do
        argument :id, GraphQL::Types::ID
        argument :household_id, GraphQL::Types::ID
        argument :custody, Types::CustodyInput, required: :nullable
      end

      authed_field :submit_task_for_child, Types::TimelineItemType, null: false,
        description: "A kid says they've done a task assigned to them. If they need their tasks checked, it waits for a " \
          "grown-up (reviewTaskSubmission); otherwise it's marked done by them. Already waiting, it's left as it is." do
        argument :id, GraphQL::Types::ID
        argument :child_id, GraphQL::Types::ID
        argument :next_due_at, GraphQL::Types::ISO8601DateTime, required: false,
          description: "The nextDueAt they saw (null: none), as for completeTimelineItem"
      end

      authed_field :withdraw_task_submission, Types::TimelineItemType, null: false,
        description: "Takes back a kid's word that they've done a task, while it's waiting to be checked" do
        argument :id, GraphQL::Types::ID, description: "The task's id"
      end

      authed_field :review_task_submission, Types::TimelineItemType, null: false,
        description: "Checks a task a kid says they've done: approved, it's marked done by them (earning its points); " \
          "sent back, it stays to do, with a note for them. Any grown-up in the household can." do
        argument :id, GraphQL::Types::ID, description: "The submission's id"
        argument :approve, GraphQL::Types::Boolean
        argument :note, String, required: false, description: "Sent back: why"
      end

      authed_field :tick_checklist_step, Types::TimelineItemType, null: false,
        description: "Ticks off one of a task's steps (or unticks it, with done: false)" do
        argument :id, GraphQL::Types::ID
        argument :index, Integer, description: "Its position, from 0"
        argument :done, GraphQL::Types::Boolean, required: false, default_value: true
      end

      authed_field :pay_allowance, Types::ChildType, null: false,
        description: "Pays out points of a kid's balance in a household, as money or a reward. Any grown-up there can." do
        argument :id, GraphQL::Types::ID
        argument :household_id, GraphQL::Types::ID
        argument :points, Integer, required: false, description: "Defaults to their whole balance"
        argument :note, String, required: false, description: "What it was for, such as a reward"
      end

      authed_field :set_point_value, Types::HouseholdType, null: false,
        description: "Sets what a kid's point is worth in a household, in cents (null: points aren't money). Any grown-up there can." do
        argument :household_id, GraphQL::Types::ID
        argument :cents, Integer, required: :nullable
      end
    end

    def add_child(name:, birthday: nil, needs_approval: true, guardian_ids: nil)
      household = current_user.household or raise GraphQL::ExecutionError, "Switch to a household first"
      others = household.adults.where(id: Array(guardian_ids)).where.not(id: current_user.id).to_a

      kid = User.transaction do
        kid = User.create!(name:, child: true)
        kid.create_child_profile!(birthday:, needs_approval:)
        household.users << kid
        [ current_user, *others ].each { |parent| Guardianship.create!(child: kid, guardian: parent) }
        kid
      end
      announce(household)
      kid
    end

    def edit_child(id:, name: nil, **profile_args)
      kid = my_child(id)
      ChildProfile::LISTS.each_key { |list| profile_args[list] = profile_args[list].map(&:to_h) if profile_args[list] }

      User.transaction do
        kid.update!(name:) if name
        (kid.child_profile || kid.build_child_profile).update!(**profile_args)
      end
      kid.households.each { |household| announce(household) }
      kid
    end

    def set_child_guardian(id:, user_id:, guardian:)
      kid = my_child(id)
      adult = User.adults.where(id: HouseholdMembership.where(household_id: kid.households.select(:id)).select(:user_id))
        .find_by(id: user_id) or raise GraphQL::ExecutionError, "They need to be in one of #{kid.name}'s households"

      if guardian
        Guardianship.find_or_create_by!(child: kid, guardian: adult)
      else
        raise GraphQL::ExecutionError, "#{kid.name} needs at least one parent" if kid.guardians.where.not(id: adult.id).none?

        Guardianship.where(child: kid, guardian: adult).delete_all
      end
      kid.households.each { |household| announce(household) }
      kid
    end

    def remove_child(id:, household_id:)
      household = current_user.households.find(household_id)
      kid = household.kids.find(id)
      unless current_user.guardian_of?(kid) || household.owned_by?(current_user)
        raise GraphQL::ExecutionError, "Only #{kid.name}'s parents or the household's owner can remove them"
      end

      kid.leave_household_as_child!(household)
      HouseholdChannel.changed(household.id, "households")
      true
    end

    def create_child_link(id:)
      link = ChildLink.create!(child: my_child(id), created_by: current_user)
      { code: link.code.scan(/.{4}/).join("-"), expires_at: link.expires_at }
    end

    def use_child_link(code:)
      household = current_user.household or raise GraphQL::ExecutionError, "Switch to a household first"
      # Checked where the kid's being added, not where the code was made: that's the household
      # taking on a second home
      require_feature!(:two_homes, household:)
      link = ChildLink.find_by_code(code) or raise GraphQL::ExecutionError, "That code isn't right. Check it and try again."

      link.use!(current_user, household)
      link.child
    rescue ChildLink::Unusable => e
      raise GraphQL::ExecutionError, e.message
    end

    def set_child_custody(id:, household_id:, custody:)
      kid = my_child(id)
      household = current_user.households.find(household_id)
      raise GraphQL::ExecutionError, "#{kid.name} isn't in #{household.name}" unless household.users.exists?(kid.id)

      require_feature!(:two_homes, household:)
      raise GraphQL::ExecutionError, custody.errors.first if custody && !custody.valid?

      HouseholdMembership.set_custody!(child: kid, household:, custody:)
      kid
    end

    def submit_task_for_child(id:, child_id:, **seen)
      item = current_user.household_timeline_items.find(id)
      kid = item.household.kids.find(child_id)
      raise GraphQL::ExecutionError, "That isn't one of #{kid.name}'s tasks" unless item.assigned_to?(kid)

      was_due = seen.key?(:next_due_at) ? seen[:next_due_at] : TimelineItem::UNSEEN
      unless (kid.child_profile || kid.build_child_profile).needs_approval?
        item.complete!(by: kid, was_due:)
        return item
      end

      submission = item.with_lock do
        raise TimelineItem::ChangedSince, "It's already been marked done" if item.done?
        unless was_due.equal?(TimelineItem::UNSEEN) || item.due_at?(was_due)
          raise TimelineItem::ChangedSince, "It's changed since you last saw it. Have another look."
        end
        next if item.task_submissions.pending.exists?

        item.task_submissions.create!(child: kid, was_due_at: item.next_due_at, submitted_at: Time.current)
      end
      Notification.task_submitted!(submission) if submission
      item
    rescue TimelineItem::ChangedSince => e
      raise GraphQL::ExecutionError, e.message
    end

    def withdraw_task_submission(id:)
      item = current_user.household_timeline_items.find(id)
      item.task_submissions.pending.find_each { |submission| submission.update!(status: "withdrawn") }
      item
    end

    def review_task_submission(id:, approve:, note: nil)
      submission = TaskSubmission.where(timeline_item_id: current_user.household_timeline_items.select(:id)).find(id)
      approve ? submission.approve!(by: current_user) : submission.send_back!(by: current_user, note:)
      submission.timeline_item.reload
    rescue TaskSubmission::CannotReview => e
      raise GraphQL::ExecutionError, e.message
    end

    def tick_checklist_step(id:, index:, done:)
      current_user.household_timeline_items.find(id).tick_step!(index, done:)
    rescue ArgumentError => e
      raise GraphQL::ExecutionError, e.message
    end

    def pay_allowance(id:, household_id:, points: nil, note: nil)
      household = current_user.households.find(household_id)
      kid = household.kids.find(id)
      require_feature!(:points, household:)
      Allowance.new(child: kid, household:).pay!(by: current_user, points:, note:)
      kid
    rescue ArgumentError => e
      raise GraphQL::ExecutionError, e.message
    end

    def set_point_value(household_id:, cents:)
      household = current_user.households.find(household_id)
      require_feature!(:points, household:)
      household.update!(point_value_cents: cents)
      announce(household)
      household
    end

    private

    # A kid in one of your households who you're a parent of
    def my_child(id)
      kid = User.kids.where(id: HouseholdMembership.where(household_id: current_user.households.select(:id)).select(:user_id))
        .find(id)
      raise GraphQL::ExecutionError, "Only #{kid.name}'s parents can do that" unless current_user.guardian_of?(kid)

      kid
    end

    def announce(household)
      HouseholdChannel.changed(household.id, "children")
      HouseholdChannel.changed(household.id, "households")
    end
  end
end
