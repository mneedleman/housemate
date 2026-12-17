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
  KINDS = %w[announcement child_joined member_left pause_ending suggestion task_due_soon task_overdue task_submitted test turn_passed].freeze

  belongs_to :user
  # Cleared when they're deleted (params keeps their names)
  belongs_to :household, optional: true
  belongs_to :actor, class_name: "User", optional: true

  validates :kind, inclusion: { in: KINDS }

  scope :unread, -> { where(read_at: nil) }
  scope :newest_first, -> { order(created_at: :desc, id: :desc) }

  # Every device the recipient has open refreshes its bell, including on reads and deletions
  after_commit { UserChannel.notifications_changed(user) }
  # And phones and browsers with push turned on get it too (see #push?)
  after_create_commit(if: :push?) { PushNotificationJob.perform_later(self) }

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

  # A reminder that a task is coming up (days > 0) or overdue (days < 0). See TaskReminder. A kid's
  # task (child: theirs, not the recipient's) goes to the kid's parents, saying whose it is.
  def self.task_reminder!(user:, item:, days:, child: nil)
    create!(
      user:, household: item.household, kind: days.negative? ? "task_overdue" : "task_due_soon",
      params: { task_title: item.title, household_name: item.household.name, timeline_item_id: item.id, days:,
                child_name: child&.name }.compact
    )
  end

  # Someone used a code (ChildLink) to add a kid to their household, becoming one of the kid's
  # parents: the kid's other parents hear about it. Not linked to that household, which they aren't in.
  def self.child_joined!(user:, child:, by:, household:)
    create!(
      user:, actor: by, kind: "child_joined",
      params: { child_name: child.name, adder_name: by.name.presence || by.email, household_name: household.name }
    )
  end

  # A kid says they've done a task: their parents in its household are asked to check it (anyone
  # in the household, if none of their parents are). See TaskSubmission.
  def self.task_submitted!(submission)
    item = submission.timeline_item
    kid = submission.child
    adults = item.household.adults.to_a
    parents = adults.select { |adult| adult.guardian_of?(kid) }
    (parents.presence || adults).each do |user|
      create!(
        user:, household: item.household, kind: "task_submitted",
        params: { task_title: item.title, household_name: item.household.name, timeline_item_id: item.id,
                  child_name: kid.name, task_submission_id: submission.id }
      )
    end
  end

  # A change offered to them (Suggestion), while it's waiting for an answer. Only pushed when
  # asked: suggestions shouldn't add to the reminders people already get.
  def self.suggestion!(suggestion, push: false)
    create!(
      user: suggestion.user, household: suggestion.household, kind: "suggestion",
      params: { suggestion_id: suggestion.id, title: suggestion.title, push: }
    )
  end

  # A rotating task's turn came to them because whoever's turn it was is away (Pause). Who's away
  # isn't said: only that it's theirs.
  # A kid's turn goes to their parents there, saying whose it is.
  def self.turn_passed!(user:, item:)
    params = { task_title: item.title, household_name: item.household.name, timeline_item_id: item.id }
    return create!(user:, household: item.household, kind: "turn_passed", params:) unless user.child?

    item.household.adults.where(id: user.guardians.select(:id)).each do |parent|
      create!(user: parent, household: item.household, kind: "turn_passed", params: params.merge(child_name: user.name))
    end
  end

  # The day before a pause ends: what's coming up once it does
  def self.pause_ending!(user:, pause:, due_this_week:)
    create!(
      user:, household: pause.household, kind: "pause_ending",
      params: { pause_id: pause.id, due_this_week:, household_name: pause.household&.name }
    )
  end

  # A one-off message from us to everyone with an account (kids can't sign in, so they're left
  # out), made with `rails notifications:announce`. Each announcement has a key, and anyone who
  # already has the one with that key is skipped, so running it again only reaches people who
  # signed up since. Returns how many were sent (or, with dry_run, would be).
  def self.announce!(key:, message:, title: nil, url: nil, push: true, dry_run: false)
    raise ArgumentError, "An announcement needs a key and a message" if key.blank? || message.blank?
    raise ArgumentError, "The link must be a page in the app, like /dashboard" if url.present? && !url.match?(%r{\A/(?!/)})

    already = where(kind: "announcement").where("params ->> 'key' = ?", key).select(:user_id)
    recipients = User.adults.where.not(id: already)
    return recipients.count if dry_run

    params = { key:, message:, title: title.presence, url: url.presence, push: }.compact
    count = 0
    recipients.find_each do |user|
      create!(user:, kind: "announcement", params:)
      count += 1
    end
    count
  end

  def read? = read_at.present?

  # Everything goes to devices with push on, except suggestions not marked to and announcements
  # marked not to
  def push?
    case kind
    when "suggestion" then params["push"] == true
    when "announcement" then params["push"] != false
    else true
    end
  end

  # What a push notification shows: a title, the message, and the page tapping it opens
  def push_payload
    title, url = case kind
    when "task_due_soon" then [ "Coming up", "/timeline" ]
    when "task_overdue" then [ "Overdue", "/timeline" ]
    when "test" then [ "Test notification", "/dashboard" ]
    when "suggestion" then [ "A suggestion", "/timeline" ]
    when "turn_passed" then [ params["child_name"] ? "#{params['child_name']}'s turn" : "Your turn", "/timeline" ]
    when "task_submitted" then [ "Check a task", "/kids" ]
    when "child_joined" then [ "#{params['child_name']} has another home", "/kids" ]
    when "pause_ending" then [ "Back tomorrow", "/timeline" ]
    when "announcement" then [ params["title"] || "No Butler", params["url"] || "/dashboard" ]
    else [ "No Butler", "/households" ]
    end
    { title:, body: message, url:, tag: "notification-#{id}" }
  end

  def message
    case kind
    when "announcement"
      params["message"]
    when "member_left"
      parts = [ "#{params['member_name']} left #{params['household_name']}." ]
      parts << "You're now its owner." if params["made_owner"]
      count = params["unassigned_tasks"].to_i
      parts << "Their #{count == 1 ? 'task there was' : "#{count} tasks there were"} unassigned." if count.positive?
      parts.join(" ")
    when "test"
      "This is a test. If it reached your phone or computer, push notifications are working."
    when "suggestion"
      params["title"]
    when "task_due_soon"
      days = params["days"].to_i
      "#{whose}#{task_name} is due #{days == 1 ? 'tomorrow' : "in #{days} days"}."
    when "task_overdue"
      days = -params["days"].to_i
      "#{whose}#{task_name} is #{days} #{'day'.pluralize(days)} overdue."
    when "turn_passed"
      "#{task_name} is #{params['child_name'] ? "#{params['child_name']}'s" : 'your'} turn next."
    when "task_submitted"
      "#{params['child_name']} says #{task_name} is done. Check it?"
    when "child_joined"
      "#{params['adder_name']} added #{params['child_name']} to #{params['household_name']}, and is now one of their parents. " \
        "If that's not right, remove them as a parent on #{params['child_name']}'s page."
    when "pause_ending"
      count = params["due_this_week"].to_i
      due = count.zero? ? "Nothing's due in the week after." : "#{count} #{'task'.pluralize(count)} due in the week after."
      [ "Your tasks#{" in #{params['household_name']}" if params['household_name']} are back tomorrow.", due ].join(" ")
    end
  end

  private

  # "Sam's " for a reminder about a kid's task
  def whose = params["child_name"] ? "#{params['child_name']}'s " : ""

  def task_name
    "\u201C#{params['task_title']}\u201D in #{params['household_name']}"
  end
end
