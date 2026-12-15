class AddRemindersPromptDismissedAtToUsers < ActiveRecord::Migration[8.1]
  def change
    # When they dismissed the timeline card offering to turn on reminders; it never shows again after
    add_column :users, :reminders_prompt_dismissed_at, :datetime
  end
end
