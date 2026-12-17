# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  assignee_ids      :integer          default([]), not null, is an Array
#  body              :text
#  checklist         :jsonb            not null
#  checklist_done    :integer          default([]), not null, is an Array
#  deleted_at        :datetime
#  due_time          :string
#  last_completed_at :datetime
#  next_due_at       :datetime
#  paused_at         :datetime
#  paused_until      :datetime
#  points            :integer
#  private           :boolean          default(FALSE), not null
#  schedule          :jsonb
#  time_zone         :string
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  household_id      :bigint           not null
#  request_id        :string
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_ids            (assignee_ids) USING gin
#  index_timeline_items_on_deleted_at              (deleted_at)
#  index_timeline_items_on_household_id            (household_id)
#  index_timeline_items_on_user_id                 (user_id)
#  index_timeline_items_on_user_id_and_request_id  (user_id,request_id) UNIQUE WHERE (request_id IS NOT NULL)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
require "test_helper"

class TimelineItemTest < ActiveSupport::TestCase
  # test "the truth" do
  #   assert true
  # end
end
