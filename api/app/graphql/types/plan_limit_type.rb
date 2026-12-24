module Types
  class PlanLimitType < BaseObject
    description "One of the limits that comes with your plan (Plans)"

    field :max, Integer, description: "How many your plan allows; null: no limit"
    field :used, Integer, null: false, description: "How many count toward it now"
  end
end
