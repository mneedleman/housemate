class AddDynamicItemColorsToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :dynamic_item_colors, :boolean, null: false, default: false
  end
end
