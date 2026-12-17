# Tasks someone has asked not to be reminded about ("Don't remind me about this"). Theirs alone:
# housemates still hear about the task as usual.
class CreateTaskReminderMutes < ActiveRecord::Migration[8.1]
  def change
    create_table :task_reminder_mutes do |t|
      t.references :user, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :timeline_item, null: false, foreign_key: { on_delete: :cascade }
      t.datetime :created_at, null: false
    end
    add_index :task_reminder_mutes, [ :user_id, :timeline_item_id ], unique: true
  end
end
