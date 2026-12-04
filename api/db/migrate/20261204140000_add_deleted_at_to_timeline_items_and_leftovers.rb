# Soft deletes (paranoia): deleted tasks and leftovers wait in the recovery bin until restored
# or deleted for good
class AddDeletedAtToTimelineItemsAndLeftovers < ActiveRecord::Migration[8.1]
  def change
    add_column :timeline_items, :deleted_at, :datetime
    add_index :timeline_items, :deleted_at
    add_column :leftovers, :deleted_at, :datetime
    add_index :leftovers, :deleted_at
  end
end
