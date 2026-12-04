# Tasks can optionally be assigned to one member of their household
class AddAssigneeToTimelineItems < ActiveRecord::Migration[8.1]
  def change
    add_reference :timeline_items, :assignee, foreign_key: { to_table: :users }, null: true
  end
end
