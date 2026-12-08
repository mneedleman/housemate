class AddRemindersMutedToHouseholdsUsers < ActiveRecord::Migration[8.1]
  def change
    # Set when a member doesn't want reminders or overdue notices for this household's tasks
    add_column :households_users, :reminders_muted, :boolean, default: false, null: false
  end
end
