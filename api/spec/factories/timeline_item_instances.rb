# == Schema Information
#
# Table name: timeline_item_instances
#
#  id               :bigint           not null, primary key
#  assignee_ids     :integer          default([]), not null, is an Array
#  completed_at     :datetime
#  points           :integer
#  scheduled_for    :datetime
#  skipped_at       :datetime
#  snoozed_at       :datetime
#  snoozed_until    :datetime
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  timeline_item_id :bigint           not null
#  user_id          :bigint
#
# Indexes
#
#  idx_on_timeline_item_id_scheduled_for_0662a50ee2         (timeline_item_id,scheduled_for)
#  index_timeline_item_instances_on_user_id_and_created_at  (user_id,created_at)
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id)
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
FactoryBot.define do
  factory :timeline_item_instance do
  end
end
