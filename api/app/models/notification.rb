# An in-app message to one user. Names are copied into params when it's created, so the
# message still makes sense once the household or the person it mentions is gone.
# == Schema Information
#
# Table name: notifications
#
#  id           :bigint           not null, primary key
#  kind         :string           not null
#  params       :jsonb            not null
#  read_at      :datetime
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  actor_id     :bigint
#  household_id :bigint
#  user_id      :bigint           not null
#
# Indexes
#
#  index_notifications_on_actor_id                (actor_id)
#  index_notifications_on_household_id            (household_id)
#  index_notifications_on_user_id                 (user_id)
#  index_notifications_on_user_id_and_created_at  (user_id,created_at)
#
# Foreign Keys
#
#  fk_rails_...  (actor_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
class Notification < ApplicationRecord
  KINDS = %w[member_left].freeze

  belongs_to :user
  # Cleared when they're deleted (params keeps their names)
  belongs_to :household, optional: true
  belongs_to :actor, class_name: "User", optional: true

  validates :kind, inclusion: { in: KINDS }

  scope :unread, -> { where(read_at: nil) }
  scope :newest_first, -> { order(created_at: :desc, id: :desc) }

  # Every device the recipient has open refreshes its bell, including on reads and deletions
  after_commit { UserChannel.notifications_changed(user) }

  # Tells the household's owner that someone left. Their tasks there have already been
  # unassigned by the time it's read, so the count is taken beforehand.
  def self.member_left!(household:, member:, unassigned_tasks:, made_owner:)
    create!(
      user: household.owner, household:, actor: member, kind: "member_left",
      params: {
        member_name: member.name.presence || member.email,
        household_name: household.name,
        unassigned_tasks:,
        made_owner:
      }
    )
  end

  def read? = read_at.present?

  def message
    case kind
    when "member_left"
      parts = [ "#{params['member_name']} left #{params['household_name']}." ]
      parts << "You're now its owner." if params["made_owner"]
      count = params["unassigned_tasks"].to_i
      parts << "Their #{count == 1 ? 'task there was' : "#{count} tasks there were"} unassigned." if count.positive?
      parts.join(" ")
    end
  end
end
