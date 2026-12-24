require "rails_helper"

RSpec.describe Features do
  let(:household) { create(:household) }
  let(:user) { create(:user, household:, households: [ household ]) }
  let(:features) { described_class.new(user:, household:) }

  before do
    stub_const("Features::CATALOG", {
      shopping: {},
      beta_board: { flag: true },
      kids: { paid: true },
      kids_beta: { paid: true, flag: true }
    })
  end

  it "has a feature that's neither flagged nor paid for" do
    expect(features.enabled?(:shopping)).to be(true)
  end

  it "refuses to answer for a feature that isn't in the catalog, so a typo can't hide one" do
    expect { features.enabled?(:shoping) }.to raise_error(ArgumentError, /isn't in Features::CATALOG/)
  end

  describe "a flagged feature" do
    it "is off until its flag is on" do
      expect(features.enabled?(:beta_board)).to be(false)
      Flipper.enable(:beta_board)
      expect(described_class.new(user:, household:).enabled?(:beta_board)).to be(true)
    end

    it "can be on for one person" do
      Flipper.enable_actor(:beta_board, user)

      expect(features.enabled?(:beta_board)).to be(true)
      expect(described_class.new(user: create(:user), household: nil).enabled?(:beta_board)).to be(false)
    end

    it "can be on for one household, for everyone in it" do
      Flipper.enable_actor(:beta_board, household)

      expect(features.enabled?(:beta_board)).to be(true)
      expect(described_class.new(user:, household: create(:household)).enabled?(:beta_board)).to be(false)
    end

    it "can be on for system admins" do
      Flipper.enable_group(:beta_board, :system_admins)

      expect(features.enabled?(:beta_board)).to be(false)
      user.update!(system_admin: true)
      expect(described_class.new(user:, household:).enabled?(:beta_board)).to be(true)
    end
  end

  describe "a paid feature" do
    it "is off on the free plan" do
      expect(features.enabled?(:kids)).to be(false)
    end

    it "is on when the household has Plus" do
      household.entitlements.create!(product: "plus")

      expect(features.enabled?(:kids)).to be(true)
    end

    it "is on when the person has Plus, in any household" do
      user.entitlements.create!(product: "plus")

      expect(described_class.new(user:, household: create(:household)).enabled?(:kids)).to be(true)
    end

    it "is off once Plus has ended, or before it starts" do
      household.entitlements.create!(product: "plus", starts_at: 2.months.ago, ends_at: 1.month.ago)
      household.entitlements.create!(product: "plus", starts_at: 1.day.from_now)

      expect(features.enabled?(:kids)).to be(false)
    end

    it "comes with an add-on that includes it" do
      stub_const("Plans::PRODUCTS", Plans::PRODUCTS.merge("addon:kids" => { features: [ :kids ] }))
      user.entitlements.create!(product: "addon:kids")

      expect(features.enabled?(:kids)).to be(true)
    end

    it "needs both its flag and a plan when it's flagged too" do
      household.entitlements.create!(product: "plus")
      expect(features.enabled?(:kids_beta)).to be(false)

      Flipper.enable(:kids_beta)
      expect(described_class.new(user:, household:).enabled?(:kids_beta)).to be(true)
      expect(described_class.new(user: create(:user), household: nil).enabled?(:kids_beta)).to be(false)
    end
  end

  it "lists the features that are off, so one taken out of the catalog counts as on" do
    household.entitlements.create!(product: "plus")

    expect(features.disabled).to contain_exactly(:beta_board, :kids_beta)
  end
end

RSpec.describe Features::CATALOG do
  it "describes each feature with only the settings Features knows" do
    described_class.each do |key, spec|
      expect(spec.keys - %i[flag paid description]).to be_empty, "#{key} has unknown settings"
    end
  end
end
