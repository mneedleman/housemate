module Types
  class UserType < BaseObject
    field :email, String, null: false
    field :id, ID, null: false
    field :name, String
    field :household_id, ID
    field :dynamic_item_colors, Boolean, null: false,
      description: "Color timeline items by where they are in their repeat cycle instead of by due status"
    field :notification_hour, Integer, null: false,
      description: "The hour of the day (0-23, in time_zone) when task reminders and overdue notices arrive"
    field :notify_overdue_1_day, Boolean, null: false, description: "Get a notice when a task is 1 day overdue"
    field :notify_overdue_5_days, Boolean, null: false, description: "Get a notice when a task is 5 days overdue"
    field :time_zone, String, description: "IANA time zone for reminders, e.g. America/New_York; null until set (UTC)"
    field :time_zone_manual, Boolean, null: false,
      description: "Whether they chose the time zone by hand; otherwise it follows the device they last opened the app on"
    field :reminders_prompt_dismissed, Boolean, null: false,
      description: "Whether they've dismissed the timeline card offering to turn on reminders"
    field :has_push_subscription, Boolean, null: false,
      description: "Whether any of their devices gets push notifications"

    def reminders_prompt_dismissed = object.reminders_prompt_dismissed_at.present?
    def has_push_subscription = object.push_subscriptions.exists?
  end
end
