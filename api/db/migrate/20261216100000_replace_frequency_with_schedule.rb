# One schedule (jsonb) in place of frequency_value, frequency_unit and repeat_days: see Schedule,
# and project-spikes.md, "Repeat schedules". A one-off (frequency_unit never) has no schedule, and
# so has a task with no frequency set, which nothing has made since the form started requiring one.
#
# Suggestions store task attributes in change and previous (Suggestions::Change), and undo puts
# previous back, so those are rewritten too, or suggestions already applied couldn't be undone.
class ReplaceFrequencyWithSchedule < ActiveRecord::Migration[8.1]
  # The frequency_unit enum's values
  UNITS = %w[days weeks months years never].freeze
  OLD_KEYS = %w[frequency_value frequency_unit repeat_days].freeze

  def up
    add_column :timeline_items, :schedule, :jsonb

    execute <<~SQL
      UPDATE timeline_items SET schedule =
        jsonb_build_object('every', frequency_value, 'unit', (ARRAY['days', 'weeks', 'months', 'years'])[frequency_unit + 1])
        || CASE WHEN cardinality(repeat_days) > 0 AND frequency_unit = 1 THEN jsonb_build_object('weekdays', to_jsonb(repeat_days)) ELSE '{}'::jsonb END
      WHERE frequency_value IS NOT NULL AND frequency_unit BETWEEN 0 AND 3
    SQL

    rewrite_suggestions

    remove_column :timeline_items, :frequency_value
    remove_column :timeline_items, :frequency_unit
    remove_column :timeline_items, :repeat_days
  end

  # Suggestions keep their schedules: undoing an applied suggestion after rolling back would fail
  def down
    add_column :timeline_items, :frequency_value, :integer
    add_column :timeline_items, :frequency_unit, :integer, default: 0
    add_column :timeline_items, :repeat_days, :integer, array: true, default: [], null: false

    # Set days other than weekdays have no equivalent: those tasks go back to repeating after
    # they're done
    execute <<~SQL
      UPDATE timeline_items SET
        frequency_value = (schedule->>'every')::int,
        frequency_unit = array_position(ARRAY['days', 'weeks', 'months', 'years'], schedule->>'unit') - 1,
        repeat_days = COALESCE(ARRAY(SELECT jsonb_array_elements_text(schedule->'weekdays')::int), '{}')
      WHERE schedule IS NOT NULL
    SQL
    execute "UPDATE timeline_items SET frequency_unit = 4 WHERE schedule IS NULL"

    remove_column :timeline_items, :schedule
  end

  private

  # Each suggestion's change and previous: a task's frequency_value, frequency_unit and
  # repeat_days (any of them) become its schedule, filling in the rest from the task as it is
  def rewrite_suggestions
    tasks = select_rows("SELECT id, frequency_value, frequency_unit, repeat_days FROM timeline_items")
      .to_h { |id, value, unit, days| [ id, { "frequency_value" => value, "frequency_unit" => UNITS[unit.to_i], "repeat_days" => decode_array(days) } ] }

    select_rows("SELECT id, timeline_item_id, change, previous FROM suggestions").each do |id, item_id, change, previous|
      change, previous = JSON.parse(change), JSON.parse(previous)
      next unless [ change, previous ].any? { |values| values.fetch("task", {}).keys.intersect?(OLD_KEYS) }

      current = tasks.fetch(item_id, {})
      change["task"] = rewrite_task(change["task"], current) if change["task"]
      previous["task"] = rewrite_task(previous["task"], current) if previous["task"]
      execute "UPDATE suggestions SET change = #{quote(change.to_json)}, previous = #{quote(previous.to_json)} WHERE id = #{id.to_i}"
    end
  end

  def rewrite_task(task, current)
    return task unless task.keys.intersect?(OLD_KEYS)

    old = current.merge(task.slice(*OLD_KEYS))
    task.except(*OLD_KEYS).merge("schedule" => schedule_from(old["frequency_value"], old["frequency_unit"], old["repeat_days"]))
  end

  def schedule_from(value, unit, days)
    return if value.nil? || unit.nil? || unit == "never"

    { "every" => value, "unit" => unit }.merge(unit == "weeks" && days.present? ? { "weekdays" => days.sort } : {})
  end

  # Postgres hands back an integer array as "{1,3}"
  def decode_array(value)
    value.is_a?(Array) ? value : value.to_s.delete("{}").split(",").map(&:to_i)
  end

  def quote(value) = connection.quote(value)
end
