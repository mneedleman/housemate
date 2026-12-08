class AddPrivateToTimelineItems < ActiveRecord::Migration[8.1]
  def change
    # Private tasks are seen only by whoever added them (user_id), not the rest of the household
    add_column :timeline_items, :private, :boolean, default: false, null: false
  end
end
