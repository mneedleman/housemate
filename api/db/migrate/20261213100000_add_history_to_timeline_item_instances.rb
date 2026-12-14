# Each completion, skip and snooze of a task gets a row: who did it, who it was assigned to at the
# time, and the due date it was acted on. Suggestions (Suggestions::Stats) are worked out from these.
class AddHistoryToTimelineItemInstances < ActiveRecord::Migration[8.1]
  def change
    change_table :timeline_item_instances, bulk: true do |t|
      # Who did it; cleared when their account is deleted
      t.references :user, foreign_key: { on_delete: :nullify }, index: false
      t.datetime :snoozed_at
      t.datetime :snoozed_until
      # Who it was assigned to then: assignments change, and whose task was late depends on them
      t.integer :assignee_ids, array: true, default: [], null: false
    end

    add_index :timeline_item_instances, [ :timeline_item_id, :scheduled_for ]
    add_index :timeline_item_instances, [ :user_id, :created_at ]
    remove_index :timeline_item_instances, :timeline_item_id

    change_table :users, bulk: true do |t|
      # When they last used the app, to the hour (see User#seen!)
      t.datetime :last_seen_at
      t.boolean :suggestions_enabled, default: true, null: false
    end
  end
end
