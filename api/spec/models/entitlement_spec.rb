require "rails_helper"

# == Schema Information
#
# Table name: entitlements
#
#  id          :bigint           not null, primary key
#  ends_at     :datetime
#  note        :text
#  owner_type  :string           not null
#  product     :string           not null
#  source      :string           default("manual"), not null
#  starts_at   :datetime         not null
#  created_at  :datetime         not null
#  updated_at  :datetime         not null
#  external_id :string
#  owner_id    :bigint           not null
#
# Indexes
#
#  index_entitlements_on_owner                   (owner_type,owner_id)
#  index_entitlements_on_source_and_external_id  (source,external_id) UNIQUE WHERE (external_id IS NOT NULL)
#
RSpec.describe Entitlement do
  let(:household) { create(:household) }

  describe "#end!" do
    it "ends one that's started, keeping the record" do
      entitlement = household.entitlements.create!(product: "plus", starts_at: 1.day.ago)

      entitlement.end!

      expect(entitlement.reload).not_to be_active
      expect(entitlement.ends_at).to be_within(1.second).of(Time.current)
    end

    it "cancels one that hasn't started, so it never takes effect" do
      entitlement = household.entitlements.create!(product: "plus", starts_at: 1.week.from_now)

      entitlement.end!

      expect(described_class.exists?(entitlement.id)).to be(false)
      travel_to(2.weeks.from_now) { expect(household.entitlements.active).to be_empty }
    end
  end

  it "is kept when its household is deleted, and isn't in effect for anyone" do
    entitlement = household.entitlements.create!(product: "plus", starts_at: 1.day.ago)

    household.destroy!

    expect(entitlement.reload.owner).to be_nil
    expect(entitlement.owner_id).to eq(household.id)
    entitlement.end!
    expect(entitlement.reload).not_to be_active
  end

  it "needs an owner when it's made" do
    expect(described_class.new(product: "plus")).not_to be_valid
  end
end
