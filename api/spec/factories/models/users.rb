FactoryBot.define do
  factory :user do
    email { Faker::Internet.email }
    name { Faker::Name.name }
    password { Faker::Internet.password }
    email_verified_at { Time.current }

    trait :unverified do
      email_verified_at { nil }
    end

    # A kid: no account (User#child?)
    trait :child do
      child { true }
      email { nil }
      password { nil }
      email_verified_at { nil }
    end
  end
end
