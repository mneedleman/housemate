require "rails_helper"

RSpec.describe User, ".purge_abandoned_unconfirmed!" do
  def unconfirmed(made: 31.days.ago, **attrs) = create(:user, :unverified, created_at: made, **attrs)

  it "deletes accounts never confirmed, made over 30 days ago" do
    old = unconfirmed
    recent = unconfirmed(made: 29.days.ago)
    confirmed = create(:user, created_at: 1.year.ago)

    expect(described_class.purge_abandoned_unconfirmed!).to eq(1)

    expect(described_class.exists?(old.id)).to be(false)
    expect(described_class.exists?(recent.id)).to be(true)
    expect(described_class.exists?(confirmed.id)).to be(true)
  end

  it "keeps one that's in a household or owns one" do
    member = unconfirmed.tap { |user| create(:household).users << user }
    owner = unconfirmed.tap { |user| create(:household, owner: user) }

    expect(described_class.purge_abandoned_unconfirmed!).to eq(0)
    expect(described_class.where(id: [ member.id, owner.id ]).count).to eq(2)
  end

  it "keeps one with any trace on a task, a leftover, a kid or a plan" do
    household = create(:household)
    made_task = unconfirmed.tap { |user| create(:timeline_item, household:, user:) }
    # Only members can be assigned, so this is data out of step, which the check still mustn't miss
    assigned = unconfirmed.tap { |user| create(:timeline_item, household:).update_column(:assignee_ids, [ user.id ]) }
    deleted_task = unconfirmed.tap { |user| create(:timeline_item, household:, user:).destroy }
    leftover = unconfirmed.tap { |user| create(:leftover, household:, user:) }
    parent = unconfirmed.tap { |user| Guardianship.create!(guardian: user, child: create(:user, :child)) }
    paid = unconfirmed.tap { |user| user.entitlements.create!(product: "plus") }

    expect(described_class.purge_abandoned_unconfirmed!).to eq(0)
    expect(described_class.where(id: [ made_task, assigned, deleted_task, leftover, parent, paid ].map(&:id)).count).to eq(6)
  end

  it "never touches kids, who have no email to confirm" do
    kid = create(:user, :child, created_at: 1.year.ago)

    described_class.purge_abandoned_unconfirmed!

    expect(described_class.exists?(kid.id)).to be(true)
  end
end
