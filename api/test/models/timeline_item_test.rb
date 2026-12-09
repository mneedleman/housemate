# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  body              :text
#  deleted_at        :datetime
#  due_time          :string
#  frequency_unit    :integer          default("days")
#  frequency_value   :integer
#  last_completed_at :datetime
#  next_due_at       :datetime
#  private           :boolean          default(FALSE), not null
#  repeat_days       :integer          default([]), not null, is an Array
#  time_zone         :string
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  assignee_id       :bigint
#  household_id      :bigint           not null
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_id   (assignee_id)
#  index_timeline_items_on_deleted_at    (deleted_at)
#  index_timeline_items_on_household_id  (household_id)
#  index_timeline_items_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (assignee_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
require "test_helper"

class TimelineItemTest < ActiveSupport::TestCase
  # test "the truth" do
  #   assert true
  # end
end
