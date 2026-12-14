FactoryBot.define do
  factory :pet do
    name { "Biscuit" }
    species { "dog" }
    household
    user
  end

  factory :care_trip do
    sitter_name { "Jamie Chen" }
    starts_on { Date.current + 2 }
    ends_on { Date.current + 9 }
    household
    user
  end
end
