# What can be paid for, and what each product includes. A household has a plan, and a person can
# have a plan or an add-on of their own: Entitlement records who has which product, and while
# someone's in a household they get everything the household's products and their own include.
#
# Features (app/lib/features.rb) lists the features and which are paid for; a feature is on when
# its flag allows it and, if it's paid for, one of these products includes it.
module Plans
  # Everyone, without paying
  FREE = {
    limits: {
      # Households someone can be in (Plans::HouseholdLimit): ones on a product that lifts this
      # don't count. Kids aren't limited.
      households: 1
    }
  }.freeze

  # Each product: the paid features it includes (:all_paid for every one in Features::CATALOG), and
  # any limits it changes (nil: no limit). Add-ons for one person, like "addon:kids", go here too.
  PRODUCTS = {
    "plus" => { features: :all_paid, limits: { households: nil } }
  }.freeze

  # Refused because of the plan: a limit reached (code PLAN_LIMIT) or a paid feature (code
  # FEATURE_UNAVAILABLE). Mutations turn it into a GraphQL error with that code, so the apps can
  # say what it'd take instead of showing a plain error.
  class Refused < StandardError
    attr_reader :code

    def initialize(message, code:)
      super(message)
      @code = code
    end
  end

  module_function

  # The keys of the products in effect for someone in a household: theirs and the household's
  def products_for(user: nil, household: nil)
    owners = [ user, household ].compact
    return [] if owners.empty?

    Entitlement.active.where(owner: owners).distinct.pluck(:product) & PRODUCTS.keys
  end

  def includes_feature?(product, feature)
    features = PRODUCTS.fetch(product)[:features]
    features == :all_paid ? Features.paid?(feature) : Array(features).map(&:to_sym).include?(feature.to_sym)
  end

  # A limit with these products: the most generous of them and the free one. nil means no limit.
  def limit(name, products)
    values = [ FREE[:limits].fetch(name) ]
    products.each do |product|
      limits = PRODUCTS.fetch(product).fetch(:limits, {})
      values << limits[name] if limits.key?(name)
    end
    values.include?(nil) ? nil : values.max
  end

  # Whether these products take away a limit altogether
  def lifts?(name, products) = products.any? && limit(name, products).nil?
end
