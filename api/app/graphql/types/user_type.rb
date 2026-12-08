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
    field :time_zone, String, description: "IANA time zone for reminders, e.g. America/New_York; null until set (UTC)"
  end
end
