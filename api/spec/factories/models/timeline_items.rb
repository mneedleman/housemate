FactoryBot.define do
  factory :timeline_item do
    title { "Foo " }
    # A week after it's done; schedule { nil } for a one-off
    schedule { { "every" => 1, "unit" => "weeks" } }
    household
    user
  end
end
