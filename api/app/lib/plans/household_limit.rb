# How many households someone can be in: one on the free plan (Plans::FREE). A household on a
# product that lifts the limit (plus) doesn't count, and anyone can join it; someone whose own
# product lifts it isn't limited at all. Kids aren't limited: parents add them wherever they live.
#
# Checked when someone creates a household or accepts an invitation. Anyone who was already in more
# before the limit existed keeps them, but can't add another free one.
class Plans::HouseholdLimit
  attr_reader :user

  def initialize(user)
    @user = user
  end

  # nil: no limit
  def max = user.child? ? nil : Plans.limit(:households, own_products)

  # Households that count toward it
  def used = counted_households.size

  # Whether they can join this household, or create a new one (nil)
  def allows?(household = nil)
    return true if max.nil?
    return true if household && (member_of?(household) || lifted_for?(household))

    used < max
  end

  def check!(household = nil)
    return if allows?(household)

    raise Plans::Refused.new(refusal_message(household), code: "PLAN_LIMIT")
  end

  private

  def own_products = @own_products ||= Plans.products_for(user:)

  def member_of?(household) = user.households.exists?(household.id)

  def lifted_for?(household) = Plans.lifts?(:households, Plans.products_for(household:))

  def counted_households
    @counted_households ||= begin
      households = user.households.to_a
      lifted = Entitlement.active.where(owner: households).pluck(:owner_id, :product)
        .group_by(&:first).transform_values { |rows| rows.map(&:last) & Plans::PRODUCTS.keys }
        .select { |_, products| Plans.lifts?(:households, products) }.keys
      households.reject { |household| lifted.include?(household.id) }
    end
  end

  def refusal_message(household)
    already = used == 1 ? "you're already in one" : "you're already in #{used}"
    joining = household ? "To join #{household.name}, leave" : "To start another, leave"
    "The free plan includes one household, and #{already}. #{joining} your other household or upgrade to Plus."
  end
end
