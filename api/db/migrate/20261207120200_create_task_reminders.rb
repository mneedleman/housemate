class CreateTaskReminders < ActiveRecord::Migration[8.1]
  def change
    # Which reminders have gone out, so each is sent once per due date even when its
    # notification is deleted
    create_table :task_reminders do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.references :timeline_item, null: false, foreign_key: { on_delete: :cascade }
      t.string :stage, null: false
      t.datetime :due_at, null: false
      t.datetime :created_at, null: false
    end
    add_index :task_reminders, [ :user_id, :timeline_item_id, :stage, :due_at ], unique: true,
      name: "index_task_reminders_once_per_due_date"
  end
end
