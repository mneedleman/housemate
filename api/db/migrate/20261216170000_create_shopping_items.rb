# A household's shared shopping list (ShoppingItem)
class CreateShoppingItems < ActiveRecord::Migration[8.0]
  def change
    create_table :shopping_items do |t|
      t.references :household, null: false, foreign_key: { on_delete: :cascade }
      # Who added it, and who bought it; blank once their account is deleted
      t.references :user, foreign_key: { on_delete: :nullify }
      t.references :bought_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :name, null: false
      t.string :note
      t.datetime :bought_at
      t.timestamps
    end
    add_index :shopping_items, [ :household_id, :bought_at ]
  end
end
