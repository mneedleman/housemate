class AddReminderSettingsToUsers < ActiveRecord::Migration[8.1]
  def change
    # Local hour (0-23) when reminders and overdue notices go out
    add_column :users, :notification_hour, :integer, default: 9, null: false
    # IANA name, e.g. "America/New_York"; blank until the app first reports one (treated as UTC)
    add_column :users, :time_zone, :string
  end
end
