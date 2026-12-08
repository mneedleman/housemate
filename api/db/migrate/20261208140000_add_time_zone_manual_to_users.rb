class AddTimeZoneManualToUsers < ActiveRecord::Migration[8.1]
  def change
    # Off: the time zone follows whichever device they last opened the app on. On: they chose it by hand.
    add_column :users, :time_zone_manual, :boolean, default: false, null: false
  end
end
