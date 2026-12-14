# A change offered to one person, to make a task or a setting fit how they actually get on
# (see Suggestion and Suggestions::Generator)
class CreateSuggestions < ActiveRecord::Migration[8.1]
  def change
    create_table :suggestions do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.references :household, null: false, foreign_key: { on_delete: :cascade }
      t.references :timeline_item, foreign_key: { on_delete: :cascade }
      t.string :kind, null: false
      t.string :status, null: false, default: "pending"
      # What applying it changes, the values before, and the numbers behind it
      t.jsonb :change, null: false, default: {}
      t.jsonb :previous, null: false, default: {}
      t.jsonb :evidence, null: false, default: {}
      t.float :score, null: false, default: 0
      t.datetime :shown_at
      t.datetime :acted_at
      t.jsonb :outcome

      t.timestamps
    end

    add_index :suggestions, [ :user_id, :status ]
    # The same suggestion is never pending twice at once
    add_index :suggestions, "user_id, kind, coalesce(timeline_item_id, 0)", unique: true,
      where: "status = 'pending'", name: "index_suggestions_one_pending"
  end
end
