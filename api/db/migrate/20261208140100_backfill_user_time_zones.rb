# Everyone signed up so far is in Pacific time. Until now an unset time zone meant UTC, which put
# the default 9am reminders at 1am. Devices still correct it on their next open (time_zone_manual
# stays off).
class BackfillUserTimeZones < ActiveRecord::Migration[8.1]
  def up
    execute "UPDATE users SET time_zone = 'America/Los_Angeles' WHERE time_zone IS NULL"
  end

  def down
    # Nothing to undo: these were blank, and there's no telling them from ones set since
  end
end
