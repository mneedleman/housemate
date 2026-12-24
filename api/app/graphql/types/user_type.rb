module Types
  class UserType < BaseObject
    field :email, String, null: false, description: "Empty for a kid: kids don't have accounts"
    field :id, ID, null: false
    field :name, String
    field :is_child, Boolean, null: false, method: :child?,
      description: "A kid: a profile without an account, who ticks off their tasks on a parent's device"
    field :household_id, ID
    field :dynamic_item_colors, Boolean, null: false,
      description: "Color timeline items by where they are in their repeat cycle instead of by due status"
    field :notification_hour, Integer, null: false,
      description: "The hour of the day (0-23, in time_zone) when task reminders and overdue notices arrive"
    field :notify_overdue_1_day, Boolean, null: false, description: "Get a notice when a task is 1 day overdue"
    field :notify_overdue_5_days, Boolean, null: false, description: "Get a notice when a task is 5 days overdue"
    field :time_zone, String, description: "IANA time zone for reminders, e.g. America/New_York; null until set (UTC)"
    field :suggestions_enabled, Boolean, null: false,
      description: "Whether they're offered suggestions when a task or a setting doesn't seem to fit"
    field :terms_accepted, Boolean,
      description: "Whether you've agreed to the current terms of service and privacy policy; until you have, " \
        "the app asks you to (acceptTerms). Yours only: null for anyone else."
    field :time_zone_manual, Boolean, null: false,
      description: "Whether they chose the time zone by hand; otherwise it follows the device they last opened the app on"

    field :reminders_prompt_dismissed, Boolean,
      description: "Whether you've dismissed the timeline card offering to turn on reminders (it never shows " \
        "again after). Yours only: null for anyone else."
    field :has_push_subscription, Boolean,
      description: "Whether any of your devices gets push notifications. Yours only: null for anyone else."

    field :system_admin, Boolean,
      description: "Whether you can manage the whole app, like turning feature flags on (adminFlagsUrl). " \
        "Yours only: null for anyone else."
    field :disabled_features, [ String ],
      description: "The features you don't have in a household (your current one if not given): its flag is off " \
        "or it's paid for and neither you nor the household have a plan that includes it. Any feature not listed " \
        "is on, including ones this API no longer knows. Yours only: null for anyone else." do
      argument :household_id, ID, required: false
    end
    field :household_limit, Types::PlanLimitType,
      description: "How many households your plan lets you be in, and how many count toward it (households on " \
        "Plus don't). Creating or joining one past it is refused with code PLAN_LIMIT. Yours only: null for anyone else."

    def email = object.email.to_s

    def terms_accepted
      object.terms_accepted? if mine?
    end

    def reminders_prompt_dismissed
      object.reminders_prompt_dismissed_at.present? if mine?
    end

    def has_push_subscription
      object.push_enabled? if mine?
    end

    def system_admin
      object.system_admin? if mine?
    end

    def disabled_features(household_id: nil)
      return unless mine?

      household = household_id ? object.households.find(household_id) : object.household
      Features.new(user: object, household:).disabled.map(&:to_s)
    end

    def household_limit
      return unless mine?

      limit = Plans::HouseholdLimit.new(object)
      { max: limit.max, used: limit.used }
    end

    private

    def mine? = object.id == context[:current_user]&.id
  end
end
