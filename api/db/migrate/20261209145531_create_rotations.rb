class CreateRotations < ActiveRecord::Migration[8.1]
  def change
    create_table :rotations do |t|
      t.references :timeline_item, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.integer :current_index, default: 0, null: false
      t.integer :completion_count, default: 0, null: false
      t.integer :user_ids, array: true, default: [], null: false

      t.timestamps
    end

    add_index :rotations, :user_ids, using: :gin
  end
end
