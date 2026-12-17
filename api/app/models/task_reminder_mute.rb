# Someone has asked not to hear about a task: no upcoming reminders or overdue notices go out to
# them about it (TaskReminder), however it's assigned, until they turn them back on. Others in the
# household aren't affected. Deleted with the task or the person (by the database).
# == Schema Information
#
# Table name: task_reminder_mutes
#
#  id               :bigint           not null, primary key
#  created_at       :datetime         not null
#  timeline_item_id :bigint           not null
#  user_id          :bigint           not null
#
# Indexes
#
#  index_task_reminder_mutes_on_timeline_item_id              (timeline_item_id)
#  index_task_reminder_mutes_on_user_id_and_timeline_item_id  (user_id,timeline_item_id) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
class TaskReminderMute < ApplicationRecord
  belongs_to :user
  belongs_to :timeline_item, -> { with_deleted }
end
