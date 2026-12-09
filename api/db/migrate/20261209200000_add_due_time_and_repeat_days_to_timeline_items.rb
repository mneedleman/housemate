class AddDueTimeAndRepeatDaysToTimelineItems < ActiveRecord::Migration[8.1]
  def change
    change_table :timeline_items, bulk: true do |t|
      # "HH:MM": the time of day each due date falls at, in time_zone
      t.string :due_time
      # Days of the week (0 = Sunday … 6 = Saturday) a weekly task repeats on, in time_zone
      t.integer :repeat_days, array: true, default: [], null: false
      # The zone due_time and repeat_days are in: whoever last set them
      t.string :time_zone
    end
  end
end
