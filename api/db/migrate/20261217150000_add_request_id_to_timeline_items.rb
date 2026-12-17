# The id the app picked for the request that added a task, so the same request sent again (a retry
# after an error that hid a success) returns that task rather than adding a second one
class AddRequestIdToTimelineItems < ActiveRecord::Migration[8.1]
  def change
    add_column :timeline_items, :request_id, :string
    add_index :timeline_items, [ :user_id, :request_id ], unique: true, where: "request_id IS NOT NULL"
  end
end
