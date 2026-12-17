module Types
  # A kid (User#child?) and their care info. Anyone in a household they're in can see it; their
  # parents change it.
  class ChildType < BaseObject
    graphql_name "Child"

    field :id, ID, null: false
    field :name, String, null: false
    field :birthday, GraphQL::Types::ISO8601Date
    field :age, Integer, description: "Whole years old, from their birthday"
    field :allergies, String
    field :needs_approval, Boolean, null: false,
      description: "Whether tasks they tick off wait for a grown-up to check them before they count"
    field :medications, [ MedicationEntryType, null: false ], null: false
    field :routine, [ RoutineEntryType, null: false ], null: false
    field :contacts, [ ContactEntryType, null: false ], null: false
    field :school, [ SchoolEntryType, null: false ], null: false, description: "School, pickup and activities"
    field :notes, [ String, null: false ], null: false, description: "House rules and anything a babysitter should know"
    field :guardians, [ UserType, null: false ], null: false,
      description: "Their parents (and other grown-ups responsible for them) in your households"
    field :is_mine, Boolean, null: false, description: "Whether you're one of their parents: only they change their profile"
    field :household_count, Integer, null: false, description: "How many households they're in"

    with_options description: "In householdId (your current household if not given)" do
      field :custody, CustodyType, description: "When they're there; null: always" do
        argument :household_id, ID, required: false
      end
      field :here_today, Boolean, null: false, description: "Whether they're there today, by their custody there" do
        argument :household_id, ID, required: false
      end
      field :allowance, AllowanceType, null: false do
        argument :household_id, ID, required: false
      end
      field :open_task_count, Integer, null: false, description: "Tasks assigned to them there, still to do" do
        argument :household_id, ID, required: false
      end
    end

    def profile = object.child_profile || object.build_child_profile

    %i[birthday allergies needs_approval medications routine contacts school notes age].each do |name|
      define_method(name) { profile.public_send(name) }
    end

    # Only those in a household with you: a parent in another home isn't yours to see
    def guardians
      object.guardians.where(id: HouseholdMembership.where(household_id: current_user.households.select(:id)).select(:user_id))
        .order(:name)
    end

    def is_mine = current_user.guardian_of?(object)

    def household_count = object.households.count

    def custody(household_id: nil) = membership(household_id)&.custody_schedule

    def here_today(household_id: nil)
      schedule = custody(household_id:)
      schedule.nil? || schedule.here_on?(Time.current.in_time_zone(current_user.reminder_time_zone).to_date)
    end

    def allowance(household_id: nil)
      Allowance.new(child: object, household: household_for(household_id), time_zone: current_user.reminder_time_zone)
    end

    def open_task_count(household_id: nil)
      household_for(household_id).timeline_items.open.assigned_to(object).count
    end

    private

    def household_for(household_id)
      household_id ? current_user.households.find(household_id) : current_user.household
    end

    def membership(household_id)
      household = household_for(household_id) or return
      HouseholdMembership.find_by(household:, user: object)
    end
  end
end
