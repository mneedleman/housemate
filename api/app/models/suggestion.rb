# A change offered to one person to make a task or a setting fit how they actually get on, such as
# repeating a task less often or getting reminders at a different hour. See Suggestions for how
# they're found, and Suggestions::Change for what each one changes.
#
# pending → applied (→ undone), or dismissed ("not now"), declined ("don't suggest this"), or
# expired (unanswered for PENDING_FOR, or no longer applies).
class Suggestion < ApplicationRecord
  STATUSES = %w[pending applied dismissed declined undone expired].freeze

  belongs_to :user
  belongs_to :household
  # Kept while the task is in the recovery bin (it no longer applies then); deleted with it for good
  belongs_to :timeline_item, -> { with_deleted }, optional: true

  validates :status, inclusion: { in: STATUSES }
  validates :kind, inclusion: { in: ->(_) { Suggestions::Generator.kinds } }

  scope :pending, -> { where(status: "pending") }

  class NotPending < StandardError; end

  delegate :title, :detail, :action, :applied, to: :text

  # The one to show them now: the best pending one that still applies (any that don't are taken
  # back on the way). Marked as shown the first time.
  def self.next_for(user, now: Time.current)
    user.suggestions.pending.order(score: :desc, created_at: :asc, id: :asc).each do |suggestion|
      unless suggestion.applicable?(now:)
        suggestion.expire!
        next
      end

      suggestion.update!(shown_at: now) unless suggestion.shown_at
      return suggestion
    end
    nil
  end

  def pending? = status == "pending"

  def applied? = status == "applied"

  def applicable?(now: Time.current)
    pending? && created_at > now - Suggestions::PENDING_FOR && Suggestions::Change.applicable?(self, now:)
  end

  # Applying it again, or one that's been answered, is refused rather than repeated
  def apply!(now: Time.current)
    raise NotPending, "That suggestion has already been answered" unless pending?

    transaction do
      Suggestions::Change.apply!(self, now:)
      update!(status: "applied", acted_at: now)
    end
    clear_notification
  end

  def undo!
    raise NotPending, "Only a suggestion that's been applied can be undone" unless applied?
    raise NotPending, "That can't be undone here" unless undoable?

    transaction do
      Suggestions::Change.revert!(self)
      update!(status: "undone")
    end
  end

  # Not now, or (forever) don't suggest this kind again
  def dismiss!(forever: false, now: Time.current)
    raise NotPending, "That suggestion has already been answered" unless pending?

    update!(status: forever ? "declined" : "dismissed", acted_at: now)
    clear_notification
  end

  def expire!
    update!(status: "expired")
    clear_notification
  end

  # Push is turned on by the device itself, so only the device can turn it off again
  def undoable? = !change.key?("push")

  def text = @text ||= Suggestions::Text.new(self)

  private

  # Its note in the bell goes once it's answered
  def clear_notification
    user.notifications.where(kind: "suggestion").where("params->>'suggestion_id' = ?", id.to_s).destroy_all
  end
end
