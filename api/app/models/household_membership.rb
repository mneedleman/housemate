# A row of households_users: someone's membership of a household, and their own settings for it.
# Joining and leaving still go through the has_and_belongs_to_many associations on User and
# Household; this is for reading and changing the settings. The table has no primary key, so
# change rows with update_all.
# == Schema Information
#
# Table name: households_users
#
#  reminders_muted :boolean          default(FALSE), not null
#  household_id    :bigint
#  user_id         :bigint
#
# Indexes
#
#  index_households_users_on_household_id  (household_id)
#  index_households_users_on_user_id       (user_id)
#
class HouseholdMembership < ApplicationRecord
  self.table_name = "households_users"

  belongs_to :household
  belongs_to :user
end
