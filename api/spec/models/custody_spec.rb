require 'rails_helper'

RSpec.describe Custody do
  describe "alternate weeks" do
    # A Friday: here Fri to Thu, away the Fri to Thu after
    subject(:custody) { described_class.new(pattern: "alternate_weeks", starts_on: "2026-12-18") }

    it "is here the 7 days from the start, away the 7 after, and so on both ways" do
      expect(custody.here_on?(Date.new(2026, 12, 18))).to be(true)
      expect(custody.here_on?(Date.new(2026, 12, 24))).to be(true)
      expect(custody.here_on?(Date.new(2026, 12, 25))).to be(false)
      expect(custody.here_on?(Date.new(2026, 12, 31))).to be(false)
      expect(custody.here_on?(Date.new(2027, 1, 1))).to be(true)
      expect(custody.here_on?(Date.new(2026, 12, 17))).to be(false)
      expect(custody.here_on?(Date.new(2026, 12, 11))).to be(false)
      expect(custody.here_on?(Date.new(2026, 12, 10))).to be(true)
    end

    it "finds the next day they're back" do
      expect(custody.next_here_on_or_after(Date.new(2026, 12, 26))).to eq(Date.new(2027, 1, 1))
      expect(custody.next_here_on_or_after(Date.new(2026, 12, 20))).to eq(Date.new(2026, 12, 20))
    end

    it "says it in words, and round-trips" do
      expect(custody.label).to eq("Every other week, starting Fris (from Dec 18)")
      expect(described_class.from(custody.to_h).here_on?(Date.new(2026, 12, 25))).to be(false)
    end

    it "needs a start" do
      expect(described_class.new(pattern: "alternate_weeks").errors).to eq([ "Pick the first day of a week they're here" ])
    end
  end

  describe "weekdays" do
    subject(:custody) { described_class.new(pattern: "weekdays", weekdays: [ 1, 2, 3 ]) }

    it "is here on those days of the week" do
      expect(custody.here_on?(Date.new(2026, 12, 14))).to be(true) # Mon
      expect(custody.here_on?(Date.new(2026, 12, 17))).to be(false) # Thu
      expect(custody.label).to eq("Mon, Tue, Wed")
    end

    it "needs some days, but not all" do
      expect(described_class.new(pattern: "weekdays", weekdays: []).valid?).to be(false)
      expect(described_class.new(pattern: "weekdays", weekdays: (0..6).to_a).valid?).to be(false)
      expect(described_class.new(pattern: "weekdays", weekdays: [ 7 ]).valid?).to be(false)
    end
  end

  it "refuses an unknown pattern" do
    expect(described_class.new(pattern: "sometimes").valid?).to be(false)
  end
end
