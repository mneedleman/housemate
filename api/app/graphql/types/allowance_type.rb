module Types
  class AllowanceType < BaseObject
    description "What a kid has earned in one household (Allowance)"
    field :earned, Integer, null: false, description: "Points earned in all"
    field :paid, Integer, null: false, description: "Points paid out in all"
    field :balance, Integer, null: false, description: "Points earned and not yet paid out"
    field :earned_this_week, Integer, null: false, description: "Points earned since Monday, in your time zone"
    field :point_value_cents, Integer, description: "What a point is worth here, in cents; null if points aren't money"
    field :balance_cents, Integer, description: "The balance in cents; null if points aren't money"
    field :payouts, [ AllowancePayoutType, null: false ], null: false, description: "The latest payouts, most recent first"
  end
end
