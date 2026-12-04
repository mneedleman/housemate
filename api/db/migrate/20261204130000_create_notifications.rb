# In-app notifications, shown under the bell in the header
class CreateNotifications < ActiveRecord::Migration[8.1]
  def change
    create_table :notifications do |t|
      t.references :user, null: false, foreign_key: true
      t.references :household, foreign_key: true
      t.references :actor, foreign_key: { to_table: :users }
      t.string :kind, null: false
      # What the message needs, copied at the time so it still reads right after renames and deletions
      t.jsonb :params, null: false, default: {}
      t.datetime :read_at
      t.timestamps
    end
    add_index :notifications, [ :user_id, :created_at ]
  end
end
