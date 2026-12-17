# == Schema Information
#
# Table name: households
#
#  id                :bigint           not null, primary key
#  name              :string           not null
#  point_value_cents :integer
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  owner_id          :bigint
#
# Indexes
#
#  index_households_on_owner_id  (owner_id)
#
# Foreign Keys
#
#  fk_rails_...  (owner_id => users.id)
#
require "test_helper"

class HouseholdTest < ActiveSupport::TestCase
  # test "the truth" do
  #   assert true
  # end
end
