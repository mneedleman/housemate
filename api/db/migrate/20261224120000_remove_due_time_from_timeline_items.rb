# Tasks are due on a day, not by a time of day. Suggestions to move or remove a due time can no
# longer be applied (or taken back), so they go too, with their notifications.
class RemoveDueTimeFromTimelineItems < ActiveRecord::Migration[8.1]
  KINDS = %w[move_due_time remove_due_time].freeze

  def up
    execute <<~SQL.squish
      DELETE FROM notifications
      WHERE kind = 'suggestion'
        AND params->>'suggestion_id' IN (SELECT id::text FROM suggestions WHERE kind IN (#{quoted_kinds}))
    SQL
    execute "DELETE FROM suggestions WHERE kind IN (#{quoted_kinds})"
    remove_column :timeline_items, :due_time
  end

  # The column comes back empty: due times and those suggestions aren't restored
  def down
    add_column :timeline_items, :due_time, :string
  end

  private

  def quoted_kinds = KINDS.map { |kind| connection.quote(kind) }.join(", ")
end
