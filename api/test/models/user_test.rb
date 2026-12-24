# == Schema Information
#
# Table name: users
#
#  id                            :bigint           not null, primary key
#  admin_sign_in_count           :integer          default(0), not null
#  admin_signed_in_at            :datetime
#  auth_version                  :integer          default(0), not null
#  child                         :boolean          default(FALSE), not null
#  dynamic_item_colors           :boolean          default(FALSE), not null
#  email                         :string
#  email_verified_at             :datetime
#  last_seen_at                  :datetime
#  name                          :string
#  notification_hour             :integer          default(9), not null
#  notify_overdue_1_day          :boolean          default(TRUE), not null
#  notify_overdue_5_days         :boolean          default(TRUE), not null
#  password_digest               :string
#  reminders_prompt_dismissed_at :datetime
#  suggestions_enabled           :boolean          default(TRUE), not null
#  system_admin                  :boolean          default(FALSE), not null
#  terms_accepted_at             :datetime
#  terms_accepted_version        :string
#  time_zone                     :string
#  time_zone_manual              :boolean          default(FALSE), not null
#  tokens                        :json
#  created_at                    :datetime         not null
#  updated_at                    :datetime         not null
#  household_id                  :bigint
#
# Indexes
#
#  index_users_on_email         (email) UNIQUE
#  index_users_on_household_id  (household_id)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id)
#
require "test_helper"

class UserTest < ActiveSupport::TestCase
  # test "the truth" do
  #   assert true
  # end
end
