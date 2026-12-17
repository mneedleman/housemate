# What a kid has earned in one household: points on the tasks they've done there (each completion
# keeps the points its task had then, TimelineItemInstance#points), less what's been paid out
# (AllowancePayout). Points become money at the household's point value, if it has one.
class Allowance
  attr_reader :child, :household

  def initialize(child:, household:, time_zone: nil)
    @child = child
    @household = household
    @zone = time_zone || ActiveSupport::TimeZone["UTC"]
  end

  def earned = @earned ||= completions.sum(:points)

  def paid = @paid ||= household.allowance_payouts.where(child:).sum(:points)

  # Never below nothing: a completion undone after it was paid out takes points back, but a kid
  # doesn't end up owing any
  def balance = [ earned - paid, 0 ].max

  # Since the start of this week (Monday), in the viewer's time zone
  def earned_this_week
    completions.where(completed_at: Time.current.in_time_zone(@zone).beginning_of_week..).sum(:points)
  end

  def point_value_cents = household.point_value_cents

  def balance_cents = point_value_cents && balance * point_value_cents

  def payouts(limit: 10) = household.allowance_payouts.where(child:).order(created_at: :desc, id: :desc).limit(limit)

  # Pays out `points` of their balance (all of it by default), as money or a reward (note)
  def pay!(by:, points: nil, note: nil)
    points ||= balance
    raise ArgumentError, "There's nothing to pay out" if points <= 0
    raise ArgumentError, "That's more than #{child.name}'s balance of #{balance}" if points > balance

    household.allowance_payouts.create!(child:, points:, note:, paid_by: by,
      amount_cents: point_value_cents && points * point_value_cents)
  end

  private

  def completions
    TimelineItemInstance.completions.where(user: child)
      .where(timeline_item_id: TimelineItem.with_deleted.where(household:).select(:id))
  end
end
