# A due date a pause moved, from due_at to moved_to, so changing or ending the pause can put it
# back (Pause). Not a skip: it isn't counted in a task's history (TimelineItemInstance).
# == Schema Information
#
# Table name: paused_due_dates
#
#  id               :bigint           not null, primary key
#  due_at           :datetime         not null
#  moved_to         :datetime         not null
#  created_at       :datetime         not null
#  pause_id         :bigint           not null
#  timeline_item_id :bigint           not null
#
# Indexes
#
#  index_paused_due_dates_on_pause_id          (pause_id)
#  index_paused_due_dates_on_timeline_item_id  (timeline_item_id)
#
# Foreign Keys
#
#  fk_rails_...  (pause_id => pauses.id) ON DELETE => cascade
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#
class PausedDueDate < ApplicationRecord
  belongs_to :pause
  belongs_to :timeline_item, -> { with_deleted }
end
