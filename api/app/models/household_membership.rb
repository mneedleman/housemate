# A row of households_users: someone's membership of a household, and their own settings for it.
# Joining and leaving still go through the has_and_belongs_to_many associations on User and
# Household; this is for reading and changing the settings. The table has no primary key, so
# change rows with update_all.
# == Schema Information
#
# Table name: households_users
#
#  custody         :jsonb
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

  # When a kid is here, if they split their time between households (Custody); nil: always
  def custody_schedule = Custody.from(custody)

  # Sets (or with nil, clears) when a kid is here. Their tasks here that fall on days they're away
  # move to when they're back, and turns at rotating tasks pass over them while they're away.
  def self.set_custody!(child:, household:, custody:)
    raise ArgumentError, "Only kids have custody schedules" unless child.child?

    transaction do
      where(household:, user: child).update_all(custody: custody&.to_h)
      items = household.timeline_items.where.not(next_due_at: nil)
      items.where("timeline_items.assignee_ids = ARRAY[?]::integer[]", child.id).where.missing(:rotation)
        .find_each(&:keep_clear_of_pauses!)
      items.assigned_to(child).joins(:rotation).find_each { |item| item.rotation.pass_over_away!(notify: true) }
    end
    HouseholdChannel.changed(household.id, "children")
    HouseholdChannel.changed(household.id, "timelineItems")
  end
end
