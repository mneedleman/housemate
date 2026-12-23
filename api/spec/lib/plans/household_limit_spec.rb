require "rails_helper"

RSpec.describe Plans::HouseholdLimit do
  let(:user) { create(:user) }
  let(:limit) { described_class.new(user) }

  def join(*households) = user.update!(households: households)
  def plus(owner, **options) = owner.entitlements.create!(product: "plus", **options)

  it "allows one household on the free plan" do
    expect(limit.max).to eq(1)
    expect(limit.allows?).to be(true)

    join(create(:household))
    expect(described_class.new(user).allows?).to be(false)
  end

  it "doesn't count households on Plus, and lets anyone join one" do
    paid = create(:household)
    plus(paid)
    join(create(:household), paid)

    expect(limit.used).to eq(1)
    expect(limit.allows?).to be(false)
    other_paid = create(:household).tap { |household| plus(household) }
    expect(limit.allows?(other_paid)).to be(true)
  end

  it "has no limit for someone with Plus of their own" do
    plus(user)
    join(create(:household), create(:household))

    expect(limit.max).to be_nil
    expect(limit.allows?).to be(true)
  end

  it "lets someone already in more keep them, but not add another free one" do
    join(create(:household), create(:household))

    expect(limit.used).to eq(2)
    expect(limit.allows?).to be(false)
    expect { limit.check! }.to raise_error(Plans::Refused, /you're already in 2/) { |error| expect(error.code).to eq("PLAN_LIMIT") }
  end

  it "allows a household they're already in" do
    home = create(:household)
    join(home)

    expect(limit.allows?(home)).to be(true)
  end

  it "doesn't limit kids" do
    kid = create(:user, :child)
    kid.update!(households: [ create(:household), create(:household) ])

    expect(described_class.new(kid).allows?).to be(true)
  end

  it "ignores Plus that has ended" do
    home = create(:household)
    plus(home, starts_at: 2.months.ago, ends_at: 1.month.ago)
    join(home)

    expect(limit.used).to eq(1)
    expect(limit.allows?).to be(false)
  end
end
