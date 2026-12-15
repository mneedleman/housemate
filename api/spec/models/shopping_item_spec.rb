require 'rails_helper'

RSpec.describe ShoppingItem, type: :model do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:now) { Time.utc(2026, 12, 14, 12) }

  before { household.users << ann }

  def add(name, **attributes) = household.shopping_items.create!(name:, user: ann, **attributes)

  it "tidies the name and note, and needs a name" do
    item = add("  oat   milk ", note: "  ")

    expect(item).to have_attributes(name: "oat milk", note: nil)
    expect(household.shopping_items.new(name: " ", user: ann)).not_to be_valid
  end

  it "shows what's to buy and what was bought lately" do
    to_buy = add("Milk")
    lately = add("Eggs", bought_at: now - 1.day)
    add("Bread", bought_at: now - 3.days)

    expect(household.shopping_items.on_list(now)).to contain_exactly(to_buy, lately)
  end

  it "suggests what's bought most often and isn't on the list" do
    3.times { |i| add("Milk", bought_at: now - (i + 1).days) }
    2.times { |i| add("eggs", bought_at: now - (i + 1).days) }
    add("Bread", bought_at: now - 1.day)
    add("Bread")
    add("Caviar", bought_at: now - 200.days)

    expect(described_class.usual_names(household, now:)).to eq([ "Milk", "eggs" ])
  end

  it "prunes bought items once they're old" do
    add("Milk", bought_at: now - 100.days)
    kept = add("Eggs", bought_at: now - 10.days)
    add("Bread")

    described_class.prune!(now:)

    expect(household.shopping_items.reload.map(&:name)).to contain_exactly("Eggs", "Bread")
    expect(kept.reload).to be_bought
  end
end
