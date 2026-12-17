# A kid saying they've done a task, waiting for a grown-up to check it. Approved, the task is
# marked done by the kid (with the time they said so); sent back, it stays to do, with a note
# saying why. A task has at most one waiting at a time.
class TaskSubmission < ApplicationRecord
  STATUSES = %w[pending approved returned withdrawn].freeze

  belongs_to :timeline_item, -> { with_deleted }
  belongs_to :child, class_name: "User"
  belongs_to :reviewed_by, class_name: "User", optional: true

  validates :status, inclusion: { in: STATUSES }
  validates :note, length: { maximum: 500 }
  normalizes :note, with: ->(note) { note.strip.presence }

  scope :pending, -> { where(status: "pending") }

  # Members see it on the task, on the kid's page and in the household's list of tasks to check
  after_commit { HouseholdChannel.changed(timeline_item.household_id, "timelineItems") }

  class CannotReview < StandardError; end

  def pending? = status == "pending"

  # Marks the task done by the kid, when they said they did it. The task may have changed since
  # (done, skipped or snoozed by someone else): then there's nothing left to approve, and it's
  # withdrawn instead.
  def approve!(by:, now: Time.current)
    changed = false
    with_lock do
      raise CannotReview, "That's already been checked" unless pending?

      # First, so completing it doesn't withdraw it along with any others waiting
      update!(status: "approved", reviewed_by: by, reviewed_at: now)
      timeline_item.complete!(at: [ submitted_at, timeline_item.last_completed_at ].compact.max, by: child, was_due: was_due_at)
    rescue TimelineItem::ChangedSince
      update!(status: "withdrawn")
      changed = true
    end
    # Outside the lock's transaction, so the withdrawal is kept
    raise CannotReview, "“#{timeline_item.title}” has changed since: someone else has done, skipped or snoozed it" if changed
  end

  # Not done after all: it stays to do, with a note for the kid
  def send_back!(by:, note: nil, now: Time.current)
    with_lock do
      raise CannotReview, "That's already been checked" unless pending?

      update!(status: "returned", note:, reviewed_by: by, reviewed_at: now)
    end
  end
end
