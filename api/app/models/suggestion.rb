# == Schema Information
#
# Table name: suggestions
#
#  id               :bigint           not null, primary key
#  acted_at         :datetime
#  change           :jsonb            not null
#  evidence         :jsonb            not null
#  features         :jsonb            not null
#  kind             :string           not null
#  outcome          :jsonb
#  previous         :jsonb            not null
#  score            :float            default(0.0), not null
#  shown_at         :datetime
#  status           :string           default("pending"), not null
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  household_id     :bigint           not null
#  timeline_item_id :bigint
#  user_id          :bigint           not null
#
# Indexes
#
#  index_suggestions_on_household_id        (household_id)
#  index_suggestions_on_timeline_item_id    (timeline_item_id)
#  index_suggestions_on_user_id_and_status  (user_id,status)
#  index_suggestions_one_pending            (user_id, kind, COALESCE(timeline_item_id, (0)::bigint)) UNIQUE WHERE ((status)::text = 'pending'::text)
#
# Foreign Keys
#
#  fk_rails_...  (household_id => households.id) ON DELETE => cascade
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
# A change offered to one person to make a task or a setting fit how they actually get on, such as
# repeating a task less often or getting reminders at a different hour. See Suggestions for how
# they're found, and Suggestions::Change for what each one changes.
#
# pending → applied (→ undone), or dismissed ("not now"), declined ("don't suggest this"), or
# expired (unanswered for PENDING_FOR, or no longer applies).
#
# held_back: about 1 in 10 (Suggestions::HOLD_BACK), chosen at random when it's made, is never
# shown: the comparison group. Measuring what happens to those (Suggestions::Outcomes) shows what showing them changes.
class Suggestion < ApplicationRecord
  STATUSES = %w[pending applied dismissed declined undone expired held_back].freeze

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
  # back on the way; a failure taking one back is reported and passed over). It's marked as shown
  # by the app once it's on screen (#shown!), not here: fetching it isn't seeing it.
  def self.next_for(user, now: Time.current)
    user.suggestions.pending.order(score: :desc, created_at: :asc, id: :asc).each do |suggestion|
      return suggestion if suggestion.applicable?(now:)

      Suggestions.safely(suggestion_id: suggestion.id) { suggestion.expire! }
    end
    nil
  end

  def pending? = status == "pending"

  def applied? = status == "applied"

  def applicable?(now: Time.current)
    pending? && created_at > now - Suggestions::PENDING_FOR && Suggestions::Change.applicable?(self, now:)
  end

  # Applying it again, or one that's been answered, is refused rather than repeated. The row is
  # locked first, so two requests at once (a double tap, or the toast and the card) can't both
  # apply it. Refused because things changed since it was offered, it's taken back.
  def apply!(now: Time.current)
    transaction do
      lock!
      raise NotPending, "That suggestion has already been answered" unless pending?

      Suggestions::Change.apply!(self, now:)
      update!(status: "applied", acted_at: now)
    end
    clear_notification
  rescue Suggestions::Change::NotApplicable
    # A failure here mustn't hide why it was refused
    Suggestions.safely(suggestion_id: id) { expire! if reload.pending? }
    raise
  end

  def undo!
    transaction do
      lock!
      raise NotPending, "Only a suggestion that's been applied can be undone" unless applied?
      raise NotPending, "That can't be undone here" unless undoable?

      Suggestions::Change.revert!(self)
      update!(status: "undone")
    end
  end

  # Not now, or (forever) don't suggest this kind again
  def dismiss!(forever: false, now: Time.current)
    transaction do
      lock!
      raise NotPending, "That suggestion has already been answered" unless pending?

      update!(status: forever ? "declined" : "dismissed", acted_at: now)
    end
    clear_notification
  end

  # On screen for the first time, in the card or a toast: what deploy/report.sql counts as seen.
  # Only the first time counts, so it's safe to call again.
  def shown!(now: Time.current)
    self.class.where(id:, shown_at: nil).update_all(shown_at: now, updated_at: now)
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
