# A reminder or overdue notice that's gone out to someone, for one due date of a task. Kept so
# each goes out once, however often the sweep runs and even if the notification is deleted.
#
# Everyone hears about tasks assigned to them, to their kids (User#children: kids don't sign in, so
# their parents hear instead), and ones assigned to nobody, at their chosen hour
# (User#notification_hour) in their own time zone:
# - upcoming: tasks repeating monthly get one the day before they're due; yearly, a week before
# - overdue_1 and overdue_5: any task 1 day and 5 days past its due date
# One-offs get neither: whether to offer them is an open question (TODO.md). Nothing goes out
# about tasks that are paused today, or to anyone who's away (Pause), or about a task to anyone
# who's asked not to be reminded about it (TaskReminderMute).
# == Schema Information
#
# Table name: task_reminders
#
#  id               :bigint           not null, primary key
#  due_at           :datetime         not null
#  stage            :string           not null
#  created_at       :datetime         not null
#  timeline_item_id :bigint           not null
#  user_id          :bigint           not null
#
# Indexes
#
#  index_task_reminders_on_timeline_item_id  (timeline_item_id)
#  index_task_reminders_once_per_due_date    (user_id,timeline_item_id,stage,due_at) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
class TaskReminder < ApplicationRecord
  # How many days late each overdue notice can go out. The day after counts too, so a missed run
  # (the server was down) is caught up, but a long-overdue task doesn't set off old notices.
  OVERDUE_STAGES = { "overdue_1" => 1..2, "overdue_5" => 5..6 }.freeze
  # The setting that turns each overdue notice off (User)
  OVERDUE_OPT_OUTS = { "overdue_1" => :notify_overdue_1_day, "overdue_5" => :notify_overdue_5_days }.freeze
  STAGES = [ "upcoming", *OVERDUE_STAGES.keys ].freeze
  # Past every stage's window; kept a while longer since undoing a completion puts a due date back
  KEEP_FOR = 60.days

  belongs_to :user
  belongs_to :timeline_item, -> { with_deleted }

  validates :stage, inclusion: { in: STAGES }

  # Sends whatever's due to everyone whose hour has come today. Run hourly (lib/tasks/reminders.rake).
  # Returns how many went out.
  def self.send_due!(now: Time.current)
    # Kids don't sign in: what's theirs goes to their parents (User#remindable_timeline_items)
    members = User.adults.where(id: User.joins(:households).select(:id))
    sent = members.find_each.sum { |user| send_due_to!(user, now:) }
    where(created_at: ...now - KEEP_FOR).delete_all
    sent
  end

  def self.send_due_to!(user, now: Time.current)
    zone = user.reminder_time_zone
    local_now = now.in_time_zone(zone)
    return 0 if local_now.hour < user.notification_hour

    today = local_now.to_date
    return 0 if Pause.away?(user.id, today)

    longest_lead = TimelineItem::REMINDER_LEAD_DAYS.values.max
    latest = OVERDUE_STAGES.values.map(&:end).max
    window = (today - latest).in_time_zone(zone)...(today + longest_lead + 1).in_time_zone(zone)

    kids = user.children.to_a
    user.remindable_timeline_items.not_one_off.where(next_due_at: window).includes(:household, :rotation).count do |item|
      next false if item.pause_today

      days = (item.next_due_at.in_time_zone(zone).to_date - today).to_i
      # Theirs, or nobody's, it's about them; otherwise one of their kids'
      child = kids.find { |kid| item.assigned_to?(kid) } unless item.assignee_ids.empty? || item.assigned_to?(user)
      (stage = stage_for(item, days)) && wants?(user, stage) && remind!(user, item, stage, days, child:)
    end
  end

  # days: until it's due; negative once it's overdue
  def self.stage_for(item, days)
    if days.negative?
      OVERDUE_STAGES.find { |_, late| late.cover?(-days) }&.first
    elsif (lead = item.reminder_lead_days) && days.between?(1, lead)
      "upcoming"
    end
  end

  # Turned off, nothing's recorded either, so turning it back on catches up within the window
  def self.wants?(user, stage)
    (setting = OVERDUE_OPT_OUTS[stage]).nil? || user.public_send(setting)
  end

  def self.remind!(user, item, stage, days, child: nil)
    return false if exists?(user:, timeline_item: item, stage:, due_at: item.next_due_at)

    # A savepoint, so losing a race with another run doesn't spoil an outer transaction
    transaction(requires_new: true) do
      create!(user:, timeline_item: item, stage:, due_at: item.next_due_at)
      Notification.task_reminder!(user:, item:, days:, child:)
    end
    true
  rescue ActiveRecord::RecordNotUnique
    false
  end
end
