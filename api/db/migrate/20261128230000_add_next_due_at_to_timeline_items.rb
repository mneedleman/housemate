class AddNextDueAtToTimelineItems < ActiveRecord::Migration[8.1]
  INTERVALS = { 0 => "day", 1 => "week", 2 => "month" }.freeze

  def up
    add_column :timeline_items, :next_due_at, :datetime

    # Existing items were due one interval after they were last done (what due_at used to compute)
    INTERVALS.each do |unit, interval|
      execute <<~SQL.squish
        UPDATE timeline_items
        SET next_due_at = last_completed_at + make_interval(#{interval}s => frequency_value)
        WHERE frequency_unit = #{unit} AND last_completed_at IS NOT NULL AND frequency_value IS NOT NULL
      SQL
    end
  end

  def down
    remove_column :timeline_items, :next_due_at
  end
end
