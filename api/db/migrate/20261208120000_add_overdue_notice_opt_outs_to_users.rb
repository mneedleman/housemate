class AddOverdueNoticeOptOutsToUsers < ActiveRecord::Migration[8.1]
  def change
    # Each overdue notice (see TaskReminder::OVERDUE_STAGES) can be turned off
    add_column :users, :notify_overdue_1_day, :boolean, default: true, null: false
    add_column :users, :notify_overdue_5_days, :boolean, default: true, null: false
  end
end
