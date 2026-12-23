module Types
  class PlanEnum < BaseEnum
    description "A household's plan (Plans)"

    value "free", "What everyone gets, without paying"
    value "plus", "No Butler Plus: every paid feature, and no household limit for its members"
  end
end
