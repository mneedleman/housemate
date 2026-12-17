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
class TimelineItem < ApplicationRecord
  # Deleting moves it to the household's recovery bin (see RecoveryBinQueryType); default
  # queries leave it out. after_restore_commit lets restoring broadcast like any other change.
  acts_as_paranoid after_restore_commit: true

  belongs_to :household
  # Blank once the account that added it is deleted
  belongs_to :user, optional: true
  validates :user, presence: true, on: :create
  # Optional: who's responsible for it, any number of household members (user ids, in the order
  # they were added). Like a rotation's members there's no foreign key, so they're taken out when
  # they leave the household (Household) or delete their account (User).
  before_validation { self.assignee_ids = (assignee_ids || []).map(&:to_i).uniq }
  validate :assignees_in_household

  # Private: only whoever added it can see it, the household's owner included. It's theirs alone,
  # so it's never assigned to anyone, and it's deleted when they leave the household (Household)
  # or delete their account (User).
  before_validation { self.assignee_ids = [] if private? }
  validate :private_needs_creator

  # What someone can see in their households: everything shared, plus their own private tasks
  scope :visible_to, ->(user) { where(private: false).or(where(user_id: user.id)) }
  scope :assigned_to, ->(user) { where("timeline_items.assignee_ids @> ARRAY[?]::integer[]", user.id) }
  # Assigned to any of these people (user ids)
  scope :assigned_to_any, ->(ids) { where("timeline_items.assignee_ids && ARRAY[?]::integer[]", ids.presence || [ 0 ]) }
  scope :unassigned, -> { where(assignee_ids: []) }
  # Still to do: everything but one-offs that are done (completed, with no due date left). Those
  # stay in the database, so undoing the completion brings them back.
  scope :open, -> {
    where("timeline_items.schedule IS NOT NULL OR timeline_items.last_completed_at IS NULL " \
      "OR timeline_items.next_due_at IS NOT NULL")
  }

  include BroadcastsHouseholdChanges
  broadcasts_household_changes as: "timelineItems"

  validates :title, presence: true, length: { maximum: 200 }
  validates :body, length: { maximum: 5000 }

  # Steps within it ("Brush teeth", "Get dressed"), ticked off one at a time: checklist_done holds
  # the positions ticked. They're cleared each time it's due again, and when the steps change.
  MAX_CHECKLIST_STEPS = 30
  normalizes :checklist, with: ->(steps) { Array(steps).filter_map { |step| step.to_s.strip.presence } }
  validate :checklist_fits
  before_save :clear_checklist_ticks

  # What doing it earns (a kid's allowance, AllowancePayout); nil: nothing
  validates :points, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 1000 }, allow_nil: true

  # Kids saying they've done it, waiting for (or after) a grown-up's check; the database deletes
  # them with it for good
  has_many :task_submissions, dependent: nil

  # Which reminders went out; deleted with it (by the database, so also on purge)
  has_many :task_reminders, dependent: nil
  # Who's asked not to be reminded about it (TaskReminderMute); deleted with it by the database too
  has_many :task_reminder_mutes, dependent: nil

  # What happened each time it was due (TimelineItemInstance). Kept while it's in the recovery bin
  # (a soft delete runs dependent: :destroy, so that's not used here); deleted only with the item
  # itself, for good
  has_many :timeline_item_instances
  # Suggestions about it; the database deletes them with it for good
  has_many :suggestions, dependent: nil
  before_real_destroy { timeline_item_instances.delete_all(:delete_all) }

  # Optional: people who take turns at it (Rotation). Kept while it's in the recovery bin, like
  # the instances above; the database deletes it with the item for good. While it rotates, it's
  # assigned to one person only: whoever's turn it is.
  has_one :rotation, dependent: nil, inverse_of: :timeline_item
  validate :assignee_in_rotation
  after_save :follow_assignee_in_rotation
  # A private task is only ever its owner's, so there's nobody to take turns with; a one-off is
  # done once, so there's no next turn. Whoever's turn it was keeps it.
  after_save do
    next unless (private? || one_off?) && rotation&.persisted?

    rotation.destroy!
    # So it reads as not rotating straight away (e.g. in the mutation's response)
    association(:rotation).reset
  end

  # How it repeats (Schedule): one interval after each time it's done, or on set days. Without
  # one, it's a one-off, done once.
  attribute :schedule, Schedule::Type.new
  validate { schedule&.errors&.each { |message| errors.add(:schedule, message) } }
  scope :not_one_off, -> { where.not(schedule: nil) }

  # Repeating this rarely, it's easy to forget: those due soon get a heads-up this many days ahead.
  # (One-offs get no reminders at all: see TaskReminder.)
  REMINDER_LEAD_DAYS = { "months" => 1, "years" => 7 }.freeze

  def reminder_lead_days = schedule && REMINDER_LEAD_DAYS[schedule.unit]

  def assignees
    users = User.where(id: assignee_ids).index_by(&:id)
    assignee_ids.filter_map { |id| users[id] }
  end

  def assignees=(users)
    self.assignee_ids = users.map(&:id)
  end

  # Shorthands for one person (or nobody): taking turns, there's only ever one. Reading gives the
  # first of several.
  def assignee_id = assignee_ids.first

  def assignee_id=(id)
    self.assignee_ids = id.present? ? [ id.to_i ] : []
  end

  def assignee = assignee_id && User.find_by(id: assignee_id)

  def assignee=(user)
    self.assignee_id = user&.id
  end

  def assigned_to?(user) = assignee_ids.include?(user.id)

  # Takes someone off it, leaving anyone else on it (they left the household or deleted their account)
  def unassign!(user)
    update!(assignee_ids: assignee_ids - [ user.id ]) if assigned_to?(user)
  end

  ONE_OFF_LABEL = "One-off"

  # How it repeats, in words: "Every Mon, Thu", "Monthly on the 1st", "2 weeks after it's done"
  def repeat_label = schedule ? schedule.label : ONE_OFF_LABEL

  def one_off? = schedule.nil?

  def on_set_days? = !!schedule&.on_set_days?

  # A one-off that's been done: it's left off the timeline (see .open)
  def done? = one_off? && last_completed_at.present? && next_due_at.nil?

  # Optional: the time of day ("HH:MM") it's due by, each time it's due
  DUE_TIME_FORMAT = /\A([01]\d|2[0-3]):[0-5]\d\z/
  validates :due_time, format: { with: DUE_TIME_FORMAT, message: "must be a time like 18:30" }, allow_nil: true
  before_validation { self.due_time = nil if due_time.blank? }

  # The zone due_time and its set days are in
  validates :time_zone, inclusion: { in: ->(_) { TZInfo::Timezone.all_identifiers }, message: "isn't a time zone we know" },
    allow_nil: true

  def zone
    (time_zone && ActiveSupport::TimeZone[time_zone]) || ActiveSupport::TimeZone["UTC"]
  end

  # When it's next due. Completing schedules it one interval out (or, on set days, the next of
  # them). Choosing set days (or changing its schedule while it has them), it's due on the next of
  # them, today included, whether or not it's been done before. Otherwise a new item without a
  # chosen date gets one interval after its last-done date, and changing how often it repeats
  # reschedules it from the last completion. Editing the last-done date on its own leaves it
  # alone. With a due time, every due date falls at that time.
  before_save :schedule_next_due
  # Then, a due date that falls in a pause covering it moves past it (Pause)
  before_save :keep_clear_of_pauses
  after_save :record_pause_moves
  # The due dates pauses moved; the database deletes them with it for good
  has_many :paused_due_dates, dependent: nil

  # Given in place of a due date the caller saw, when they didn't say which they saw
  UNSEEN = Object.new.freeze

  # Taking turns, it then passes to whoever's next. A one-off is then done: it has no next due
  # date, and leaves the timeline. `by` is who did it, for its history. `was_due` is the due date
  # they saw (nil: none): if it's moved since, say because a housemate just marked it done, it's
  # refused rather than done twice, which would move it on twice and skip someone's turn.
  def complete!(at: Time.current, by: nil, was_due: UNSEEN)
    with_lock do
      raise ChangedSince, "It's already been marked done" if done?
      unless was_due.equal?(UNSEEN) || same_time?(next_due_at, was_due)
        raise ChangedSince, "It's changed since you last saw it. Have another look."
      end

      record_instance!(by:, completed_at: at, points:)
      # Done, a kid's word that they've done it is no longer waiting to be checked
      task_submissions.pending.update_all(status: "withdrawn", updated_at: Time.current)
      next update!(last_completed_at: at, next_due_at: nil) if one_off?

      # Done ahead of time, the next set day comes after the one it was due on, not the one it
      # was done on, so it isn't due again for the same day
      from = on_set_days? && next_due_at && next_due_at > at ? next_due_at : at
      update!(last_completed_at: at, next_due_at: next_due_after(from))
      rotation&.advance!
    end
  end

  class CompletedSince < StandardError; end

  # Takes back the completion made at completed_at, putting the dates back as they were before
  # it. Refused once it's been completed again since, so nobody else's completion is lost. Already
  # taken back (a retry), it's left as it is. Checked under a lock, so two at once can't both
  # pass and step a rotation back twice.
  def undo_complete!(completed_at:, last_completed_at:, next_due_at:)
    with_lock do
      unless same_time?(self.last_completed_at, completed_at)
        next if same_time?(self.last_completed_at, last_completed_at) && same_time?(self.next_due_at, next_due_at)

        raise CompletedSince, "It's been marked done again since"
      end

      instances_near(:completed_at, completed_at).last&.destroy!
      update!(last_completed_at:, next_due_at:)
      # Completing passed it on, so it goes back to whoever had it
      rotation&.step_back!
    end
  end

  # Has these people (user ids, in order) take turns at it, starting with `start`, who must be
  # one of them. Without one it starts with whoever it's assigned to if they're among them,
  # otherwise the first. An empty list stops it rotating; whoever has it keeps it.
  def rotate_between!(user_ids, start: nil)
    user_ids = user_ids.map(&:to_i)
    if start && user_ids.any? && !user_ids.include?(start.to_i)
      errors.add(:assignee, "must be someone in the rotation")
      raise ActiveRecord::RecordInvalid, self
    end

    transaction do
      if user_ids.empty?
        rotation&.destroy!
      else
        start = user_ids.index(start&.to_i || assignee_id) || 0
        (rotation || build_rotation).update!(user_ids:, current_index: start)
        update!(assignee_id: user_ids[start])
      end
      # Members see the change even when the assignee stays the same
      touch
    end
    association(:rotation).reset
    self
  end

  class CannotSnooze < StandardError; end
  class ChangedSince < StandardError; end

  # How far ahead a task can be snoozed
  MAX_SNOOZE = 1.year

  # Puts it off until `to` without marking it done: only the due date moves, so the next completion
  # still schedules from when it's actually done. Reminders follow the new date, since they're
  # recorded per due date (TaskReminder). Never brings a task forward. `by` is who snoozed it,
  # for its history. Already put off until `to` (a retry, or a housemate who chose the same
  # date), it's left as it is.
  def snooze!(to:, now: Time.current, by: nil)
    with_lock do
      next if same_time?(next_due_at, to)
      raise CannotSnooze, "It has no due date to put off" if next_due_at.nil?
      raise CannotSnooze, "Pick a date after it's due" if to <= [ now, next_due_at ].max
      raise CannotSnooze, "It can be put off a year at most" if to > now + MAX_SNOOZE

      record_instance!(by:, snoozed_at: now, snoozed_until: to)
      self.keeping_due_date = true
      update!(next_due_at: to)
    ensure
      self.keeping_due_date = false
    end
  end

  # Takes back the snooze to snoozed_until, putting back the due date it had before. Refused once
  # the due date has changed since (completed, edited or snoozed again), so nobody's change is lost.
  # Already taken back (a retry), it's left as it is.
  def undo_snooze!(snoozed_until:, next_due_at:)
    with_lock do
      unless same_time?(self.next_due_at, snoozed_until)
        next if same_time?(self.next_due_at, next_due_at)

        raise ChangedSince, "Its due date has changed since"
      end

      instances_near(:snoozed_until, snoozed_until).where(scheduled_for: (next_due_at - 1)..(next_due_at + 1))
        .last&.destroy!
      update!(next_due_at:)
    end
  end

  class CannotSkip < StandardError; end

  # Passes over the time it's due without doing it: it moves on to the due date after, and the
  # skipped one is recorded (timeline_item_instances). Like snoozing, it isn't marked done, so
  # last_completed_at stays, and taking turns, whoever has it keeps it. Overdue by more than
  # one interval, it moves on until it's due in the future again. `by` is who skipped it.
  # `was_due` is the due date they saw: if it's moved since (say it's just been skipped), it's
  # refused rather than skipping the next one too.
  def skip!(now: Time.current, by: nil, was_due: UNSEEN)
    with_lock do
      raise CannotSkip, "It has no due date to skip" if next_due_at.nil?
      raise CannotSkip, "A one-off can't be skipped: it isn't due again" if one_off?
      raise CannotSkip, "It doesn't repeat, so there's no next time to skip to" if interval.nil?
      unless was_due.equal?(UNSEEN) || same_time?(next_due_at, was_due)
        raise ChangedSince, "It's changed since you last saw it. Have another look."
      end

      due = next_due_after(next_due_at)
      due = next_due_after(due) until due > now
      record_instance!(by:, skipped_at: now)
      update!(next_due_at: due)
    end
  end

  # Takes back the skip that moved it on to skipped_until, putting back the due date it had
  # (next_due_at) and forgetting the skip. Refused once the due date has changed since, like
  # undo_snooze!, and left as it is once already taken back.
  def undo_skip!(skipped_until:, next_due_at:)
    with_lock do
      unless same_time?(self.next_due_at, skipped_until)
        next if same_time?(self.next_due_at, next_due_at)

        raise ChangedSince, "Its due date has changed since"
      end

      timeline_item_instances.skips.where(scheduled_for: (next_due_at - 1)..(next_due_at + 1))
        .order(:skipped_at).last&.destroy!
      update!(next_due_at:)
    end
  end

  # Takes it out of the recovery bin. Whoever it was assigned to may have left the household
  # meanwhile (leaving only unassigns live tasks), so they're no longer responsible for it.
  def restore_from_bin!
    transaction do
      restore!
      members = household.users.where(id: assignee_ids).pluck(:id)
      update!(assignee_ids: assignee_ids & members) if (assignee_ids - members).any?
    end
    self
  end

  def interval = schedule&.interval

  # Whose own pause would cover it: the owner of a private task, or the one person it's assigned
  # to if it doesn't rotate. Nil when only a household pause would.
  def paused_with_person_id
    if private?
      user_id
    elsif assignee_ids.size == 1 && !rotation&.persisted?
      assignee_ids.first
    end
  end

  # The pause it's in today, in its own time zone, if any
  def pause_today
    today = Time.current.in_time_zone(zone).to_date
    Pause.covering(self).on(today).order(ends_on: :desc).first
  end

  # Moves its due date past any pause it falls in, now (when a pause is planned or changed)
  def keep_clear_of_pauses!
    @check_pauses = true
    save!
  ensure
    @check_pauses = false
  end

  # Snoozing to a date leaves it there, even in a pause: it was chosen
  attr_accessor :keeping_due_date

  # Whether it's due at `time` (nil: has no due date), to the second, as the client sees it
  def due_at?(time) = same_time?(next_due_at, time)

  # What the kids it's for see: a submission waiting to be checked, or else one sent back for the
  # time it's due now (sent back, they try again)
  def current_submission
    task_submissions.pending.order(:created_at).last ||
      task_submissions.where(status: "returned", was_due_at: next_due_at).order(:reviewed_at).last
  end

  # Ticks off the step at `index` (or unticks it)
  def tick_step!(index, done: true)
    with_lock do
      raise ArgumentError, "There's no step #{index + 1}" unless index.between?(0, checklist.size - 1)

      ticked = done ? (checklist_done | [ index ]).sort : checklist_done - [ index ]
      update_column(:checklist_done, ticked) unless ticked == checklist_done
    end
    HouseholdChannel.changed(household_id, "timelineItems")
    self
  end

  private

  def keep_clear_of_pauses
    @pause_moves = []
    return if next_due_at.nil? || deleted_at || keeping_due_date
    return unless @check_pauses || new_record? || will_save_change_to_next_due_at? ||
      will_save_change_to_assignee_ids? || will_save_change_to_private?

    pauses = Pause.covering(self).where(ends_on: (next_due_at.in_time_zone(zone).to_date - 1)..).to_a
    custody = custody_covering
    return if pauses.empty? && custody.nil?

    due = next_due_at
    # Pauses can follow one another, or a kid's time away, so it may take a few moves
    10.times do
      date = due.in_time_zone(zone).to_date
      if (pause = pauses.find { |candidate| candidate.on?(date) })
        moved_to = due_past(pause, due)
        @pause_moves << [ pause, due, moved_to ]
        due = moved_to
      elsif custody && !custody.here_on?(date)
        due = due_when_here(custody, due)
      else
        break
      end
    end
    self.next_due_at = due
  end

  # A kid's custody here, if it's theirs alone (see paused_with_person_id): while they're at their
  # other home, it isn't due here. Not recorded like a pause's moves: it's for good, not a while.
  def custody_covering
    (person = paused_with_person_id) && Custody.for(person, household_id)
  end

  # On set days, the next of them they're here; otherwise the first day they're back, at the same
  # time of day
  def due_when_here(custody, due)
    if on_set_days?
      candidate = due
      30.times do
        candidate = next_due_after(candidate)
        return candidate if custody.here_on?(candidate.in_time_zone(zone).to_date)
      end
    end
    date = due.in_time_zone(zone).to_date
    days = (custody.next_here_on_or_after(date) - date).to_i
    due_time ? at_due_time(date + days) : due + days.days
  end

  def checklist_fits
    errors.add(:checklist, "can have at most #{MAX_CHECKLIST_STEPS} steps") if checklist.size > MAX_CHECKLIST_STEPS
    errors.add(:checklist, "steps can be 200 characters at most") if checklist.any? { |step| step.length > 200 }
  end

  def clear_checklist_ticks
    return if checklist_done.empty?
    return unless will_save_change_to_next_due_at? || will_save_change_to_last_completed_at? || will_save_change_to_checklist?

    self.checklist_done = []
  end

  # The first due date on or after the day the pause ends; a one-off is due that day
  def due_past(pause, due)
    back = at_due_time(pause.resumes_on)
    return back if one_off? || interval.nil?

    due = next_due_after(due) while due < back
    due
  end

  def record_pause_moves
    @pause_moves&.each do |pause, due_at, moved_to|
      paused_due_dates.create!(pause:, due_at:, moved_to:, created_at: Time.current)
    end
    @pause_moves = []
  end

  # A row of its history (TimelineItemInstance) for what's being done to it now, at the due date
  # and with the assignees it has before the change
  def record_instance!(by:, **attributes)
    timeline_item_instances.create!(user: by, scheduled_for: next_due_at, assignee_ids:, **attributes)
  end

  # The same moment, as far as the client can tell: timestamps reach it to the second, hence
  # the leeway, as in the undos. Two nils are the same (no date either way).
  def same_time?(time, other)
    time.nil? || other.nil? ? time.nil? && other.nil? : (time - other).abs < 1
  end

  # Its history rows whose `column` is `time`. Timestamps reach the client to the second, hence
  # the leeway, as in the undos.
  def instances_near(column, time)
    timeline_item_instances.where(column => (time - 1)..(time + 1)).order(:created_at)
  end

  # While it rotates, it's always someone's turn: assigning it to someone in the rotation makes
  # it theirs (see follow_assignee_in_rotation), but it can't go to anyone else or to nobody
  def assignee_in_rotation
    return if private? || !will_save_change_to_assignee_ids? || !rotation&.persisted? || rotation.destroyed?
    return if assignee_ids.size == 1 && rotation.user_ids.include?(assignee_id)

    if assignee_ids.size > 1
      errors.add(:assignees, "can't be more than one person while it takes turns (stop it rotating to assign several)")
    else
      errors.add(:assignee, "must be someone in the task's rotation (stop it rotating to assign it to anyone else)")
    end
  end

  def follow_assignee_in_rotation
    return unless saved_change_to_assignee_ids? && rotation&.persisted? && !rotation.destroyed?
    return if (index = rotation.user_ids.index(assignee_id)).nil? || index == rotation.current_index

    rotation.update!(current_index: index)
  end

  def private_needs_creator
    errors.add(:base, "Only tasks you added can be private") if private? && user.nil?
  end

  def assignees_in_household
    return if assignee_ids.empty? || !(will_save_change_to_assignee_ids? || will_save_change_to_household_id?)

    members = household ? household.users.where(id: assignee_ids).count : 0
    errors.add(:assignees, "must be members of the household") if members < assignee_ids.size
  end

  def schedule_next_due
    reschedule unless next_due_at_changed?
    # Puts any due date (chosen, rescheduled or snoozed to) at the due time, on its day
    if due_time && next_due_at && (next_due_at_changed? || due_time_changed? || time_zone_changed?)
      self.next_due_at = at_due_time(next_due_at.in_time_zone(zone).to_date)
    end
  end

  def reschedule
    return unless new_record? || schedule_changed?
    # Made a one-off, it keeps the due date it had (if any): it's still to be done, once
    return if one_off? || !schedule.valid?

    if on_set_days?
      # On set days, it's first due on the next of them, today included
      self.next_due_at = at_due_time(schedule.first_on_or_after(Time.current.in_time_zone(zone).to_date))
    elsif last_completed_at.present?
      self.next_due_at = next_due_after(last_completed_at)
    end
    # Otherwise, never done: keep whatever first due date was chosen
  end

  # When it's due next after `time`: on set days, the next of them; otherwise one interval on,
  # exactly, or with a due time, on that day at the time
  def next_due_after(time)
    return if interval.nil?
    return time + interval if !on_set_days? && due_time.nil?

    local = time.in_time_zone(zone)
    at_due_time(on_set_days? ? schedule.next_after(local.to_date) : (local + interval).to_date)
  end

  def at_due_time(date)
    hour, minute = due_time ? due_time.split(":").map(&:to_i) : [ 0, 0 ]
    zone.local(date.year, date.month, date.day, hour, minute)
  end
end
