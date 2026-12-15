# Time away (Pause), for a whole household or one person, and the due dates each pause moved
# (PausedDueDate), so changing or ending the pause can put them back
class CreatePauses < ActiveRecord::Migration[8.0]
  def change
    create_table :pauses do |t|
      # One or the other: the whole household, or one person in all their households
      t.references :household, foreign_key: { on_delete: :cascade }
      t.references :user, foreign_key: { on_delete: :cascade }
      t.references :created_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.date :starts_on, null: false
      t.date :ends_on, null: false
      t.timestamps
      t.check_constraint "num_nonnulls(household_id, user_id) = 1", name: "pauses_household_or_user"
    end
    add_index :pauses, :ends_on

    create_table :paused_due_dates do |t|
      t.references :timeline_item, null: false, foreign_key: { on_delete: :cascade }
      t.references :pause, null: false, foreign_key: { on_delete: :cascade }
      # When it was due, and when the pause moved it to
      t.datetime :due_at, null: false
      t.datetime :moved_to, null: false
      t.datetime :created_at, null: false
    end
  end
end
