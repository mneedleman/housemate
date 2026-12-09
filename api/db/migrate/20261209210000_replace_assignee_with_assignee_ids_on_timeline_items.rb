class ReplaceAssigneeWithAssigneeIdsOnTimelineItems < ActiveRecord::Migration[8.1]
  def up
    # Everyone responsible for it, like rotations.user_ids: no foreign key, so leaving a household
    # and deleting an account take people out in code (Household, User)
    add_column :timeline_items, :assignee_ids, :integer, array: true, default: [], null: false
    add_index :timeline_items, :assignee_ids, using: :gin

    execute "UPDATE timeline_items SET assignee_ids = ARRAY[assignee_id] WHERE assignee_id IS NOT NULL"

    remove_reference :timeline_items, :assignee, foreign_key: { to_table: :users }, index: true
  end

  def down
    add_reference :timeline_items, :assignee, foreign_key: { to_table: :users }, null: true, index: true

    # Only one person fits: whoever's first
    execute <<~SQL
      UPDATE timeline_items SET assignee_id = assignee_ids[1]
      WHERE cardinality(assignee_ids) > 0 AND EXISTS (SELECT 1 FROM users WHERE users.id = assignee_ids[1])
    SQL

    remove_index :timeline_items, :assignee_ids
    remove_column :timeline_items, :assignee_ids
  end
end
