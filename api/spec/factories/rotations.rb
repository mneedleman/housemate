# == Schema Information
#
# Table name: rotations
#
#  id               :bigint           not null, primary key
#  completion_count :integer          default(0), not null
#  current_index    :integer          default(0), not null
#  user_ids         :integer          default([]), not null, is an Array
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  timeline_item_id :bigint           not null
#
# Indexes
#
#  index_rotations_on_timeline_item_id  (timeline_item_id) UNIQUE
#  index_rotations_on_user_ids          (user_ids) USING gin
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#
FactoryBot.define do
  # Two members of the task's household taking turns, the first one's turn
  factory :rotation do
    timeline_item
    user_ids do
      household = timeline_item.household
      household.users << create(:user) while household.users.count < 2
      household.users.order(:id).first(2).map(&:id)
    end
  end
end
