FactoryBot.define do
  factory :leftover do
    name { "Leftovers" }
    trash_by { 3.days.from_now }
    household
    user
  end
end
