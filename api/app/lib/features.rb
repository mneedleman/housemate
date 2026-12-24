# Whether someone has a feature, in a household: its flag (Flipper) allows it, and, if it's paid
# for, a product they or the household have includes it (Plans). Ask here, not Flipper or Plans
# directly, so the rule is the same everywhere: the API refuses what this says is off
# (Types::BaseObject#require_feature!) and the apps hide it (UserType#disabled_features).
#
#   Features.new(user: current_user, household:).enabled?(:kids)
class Features
  # Every feature that's flagged or paid for. A feature not listed is always on, so to release one
  # for good, delete it here: the apps are told which features are off, never which are on, so
  # anything they gate on a key that's gone (even in an old build) shows.
  #   flag: true  needs its Flipper flag on, off until a system admin turns it on at /admin/flags
  #               (for everyone, a percentage of people, a group, or particular users or households)
  #   paid: true  needs a product that includes it (Plans::PRODUCTS; plus includes every paid one)
  #   description: shown on the flags dashboard
  # Both can be set: a paid feature still being rolled out.
  #
  #   kids: { paid: true, description: "Kids' profiles, allowance and their own screen" },
  CATALOG = {}.freeze

  class << self
    def known?(key) = CATALOG.key?(key.to_sym)
    def paid?(key) = CATALOG.dig(key.to_sym, :paid) == true
    def flagged?(key) = CATALOG.dig(key.to_sym, :flag) == true
    def flags = CATALOG.select { |_, spec| spec[:flag] }.keys
  end

  attr_reader :user, :household

  def initialize(user:, household: user&.household)
    @user = user
    @household = household
  end

  def enabled?(key)
    key = key.to_sym
    raise ArgumentError, "#{key} isn't in Features::CATALOG" unless self.class.known?(key)

    flag_on?(key) && paid_for?(key)
  end

  # Every feature that's off, for the apps to hide. Not the ones that are on: a feature taken out
  # of CATALOG is on, and an app that only knew the ones on would hide it.
  def disabled = CATALOG.keys.reject { |key| enabled?(key) }

  def products = @products ||= Plans.products_for(user:, household:)

  private

  # Flipper checks the person and the household as two actors, and the flag is on if it's on for
  # either. So a flag on for a household reaches everyone in it, and a percentage rollout reaches
  # that percentage of people plus everyone in that percentage of households: someone left out
  # themselves can have it in one household and not another. That's on purpose: households try a
  # feature together.
  def flag_on?(key)
    return true unless self.class.flagged?(key)

    Flipper.enabled?(key, *[ user, household ].compact)
  end

  def paid_for?(key)
    return true unless self.class.paid?(key)

    products.any? { |product| Plans.includes_feature?(product, key) }
  end
end
