require 'rails_helper'

RSpec.describe Schedule do
  def schedule(**attributes) = described_class.new(every: 1, **attributes)

  def date(value) = Date.parse(value)

  describe ".from" do
    it "reads what's stored, with string or symbol keys, and nil as none" do
      expect(described_class.from("every" => 2, "unit" => "weeks")).to eq(described_class.new(every: 2, unit: "weeks"))
      expect(described_class.from(every: 1, unit: "months", days: [ 15, 1 ]).days).to eq([ 1, 15 ])
      expect(described_class.from(nil)).to be_nil
    end
  end

  it "keeps lists sorted and without repeats, so schedules that mean the same are equal" do
    expect(schedule(unit: "months", days: [ -1, 15, 1, 15 ]).days).to eq([ 1, 15, -1 ])
    expect(schedule(unit: "years", dates: [ "12-10", "4-10" ]).dates).to eq([ "04-10", "12-10" ])
    expect(schedule(unit: "weeks", weekdays: [ 5, 1 ])).to eq(schedule(unit: "weeks", weekdays: [ 1, 5 ]))
    expect(schedule(unit: "weeks").to_h).to eq("every" => 1, "unit" => "weeks")
  end

  describe "#errors" do
    it "accepts each kind of set days for its own unit" do
      expect(schedule(unit: "weeks", weekdays: [ 0, 6 ])).to be_valid
      expect(schedule(unit: "months", days: [ 1, 31, -1 ])).to be_valid
      expect(schedule(unit: "months", weekdays_of_month: [ { week: 2, weekday: 1 }, { week: -1, weekday: 5 } ])).to be_valid
      expect(schedule(unit: "years", dates: [ "02-29", "12-31" ])).to be_valid
      expect(schedule(unit: "days")).to be_valid
    end

    it "refuses set days for another unit" do
      expect(schedule(unit: "months", weekdays: [ 1 ]).errors).to include("can't have weekdays when it repeats in months")
      expect(schedule(unit: "days", dates: [ "04-10" ])).not_to be_valid
    end

    it "refuses days that don't exist" do
      expect(schedule(unit: "weeks", weekdays: [ 7 ])).not_to be_valid
      expect(schedule(unit: "months", days: [ 0 ])).not_to be_valid
      expect(schedule(unit: "months", days: [ 32 ])).not_to be_valid
      expect(schedule(unit: "months", weekdays_of_month: [ { week: 5, weekday: 1 } ])).not_to be_valid
      expect(schedule(unit: "years", dates: [ "04-31" ])).not_to be_valid
      expect(schedule(unit: "years", dates: [ "April 10" ])).not_to be_valid
    end

    it "refuses both kinds of monthly set days at once" do
      expect(schedule(unit: "months", days: [ 1 ], weekdays_of_month: [ { week: 1, weekday: 6 } ])).not_to be_valid
    end

    it "allows 12 yearly dates at most" do
      twelve = (1..12).map { |month| format("%02d-01", month) }
      expect(schedule(unit: "years", dates: twelve)).to be_valid
      expect(schedule(unit: "years", dates: twelve + [ "06-15" ]).errors).to include("can have 12 dates at most")
    end

    it "needs a whole number of 1 or more, and a unit it knows" do
      expect(described_class.new(every: 0, unit: "weeks")).not_to be_valid
      expect(described_class.new(every: nil, unit: "weeks")).not_to be_valid
      expect(described_class.new(every: 1, unit: "fortnights")).not_to be_valid
    end
  end

  describe "#next_after" do
    it "on weekdays, takes the next later in the week, or the first in the week it next repeats in" do
      mon_thu = schedule(unit: "weeks", weekdays: [ 1, 4 ])
      expect(mon_thu.next_after(date("2026-12-15"))).to eq(date("2026-12-17")) # Tue → Thu
      expect(mon_thu.next_after(date("2026-12-17"))).to eq(date("2026-12-21")) # Thu → next Mon
      fortnightly = described_class.new(every: 2, unit: "weeks", weekdays: [ 1 ])
      expect(fortnightly.next_after(date("2026-12-15"))).to eq(date("2026-12-28"))
    end

    it "on days of the month, uses the last day of months without the chosen day" do
      thirty_first = schedule(unit: "months", days: [ 31 ])
      expect(thirty_first.next_after(date("2027-01-31"))).to eq(date("2027-02-28"))
      expect(thirty_first.next_after(date("2027-02-28"))).to eq(date("2027-03-31"))
      expect(schedule(unit: "months", days: [ 1, 15 ]).next_after(date("2026-12-15"))).to eq(date("2027-01-01"))
      expect(schedule(unit: "months", days: [ -1 ]).next_after(date("2028-02-01"))).to eq(date("2028-02-29"))
    end

    it "doesn't count a day twice where two chosen days fall on the same last day" do
      schedule = schedule(unit: "months", days: [ 30, 31 ])
      expect(schedule.next_after(date("2027-02-27"))).to eq(date("2027-02-28"))
      expect(schedule.next_after(date("2027-02-28"))).to eq(date("2027-03-30"))
    end

    it "every few months, skips the months in between" do
      expect(described_class.new(every: 3, unit: "months", days: [ 1 ]).next_after(date("2026-12-15"))).to eq(date("2027-03-01"))
    end

    it "on weekdays in the month, finds the second Monday and the last Friday" do
      second_monday = schedule(unit: "months", weekdays_of_month: [ { week: 2, weekday: 1 } ])
      expect(second_monday.next_after(date("2026-12-15"))).to eq(date("2027-01-11"))
      expect(second_monday.next_after(date("2026-12-01"))).to eq(date("2026-12-14"))
      last_friday = schedule(unit: "months", weekdays_of_month: [ { week: -1, weekday: 5 } ])
      expect(last_friday.next_after(date("2026-12-15"))).to eq(date("2026-12-25"))
      expect(last_friday.next_after(date("2026-12-25"))).to eq(date("2027-01-29"))
    end

    it "on yearly dates, takes the next date, and February 28 for the 29th in other years" do
      twice = schedule(unit: "years", dates: [ "04-10", "12-10" ])
      expect(twice.next_after(date("2026-12-15"))).to eq(date("2027-04-10"))
      expect(twice.next_after(date("2027-04-10"))).to eq(date("2027-12-10"))
      leap = schedule(unit: "years", dates: [ "02-29" ])
      expect(leap.next_after(date("2026-03-01"))).to eq(date("2027-02-28"))
      expect(leap.next_after(date("2027-03-01"))).to eq(date("2028-02-29"))
      expect(described_class.new(every: 2, unit: "years", dates: [ "04-10" ]).next_after(date("2026-04-10"))).to eq(date("2028-04-10"))
    end
  end

  describe "#first_on_or_after" do
    it "includes the day itself" do
      expect(schedule(unit: "months", days: [ 15 ]).first_on_or_after(date("2026-12-15"))).to eq(date("2026-12-15"))
    end

    it "is the very next set day, even repeating every few months: those are counted from there" do
      expect(described_class.new(every: 3, unit: "months", days: [ 1 ]).first_on_or_after(date("2026-12-15"))).to eq(date("2027-01-01"))
      expect(described_class.new(every: 2, unit: "weeks", weekdays: [ 1 ]).first_on_or_after(date("2026-12-15"))).to eq(date("2026-12-21"))
    end
  end

  describe "#label" do
    it "says it's from when it's done, without set days" do
      expect(described_class.new(every: 2, unit: "weeks").label).to eq("2 weeks after it's done")
      expect(schedule(unit: "days").label).to eq("A day after it's done")
    end

    it "names the set days" do
      expect(schedule(unit: "weeks", weekdays: [ 1 ]).label).to eq("Every Monday")
      expect(schedule(unit: "weeks", weekdays: [ 4, 1 ]).label).to eq("Every Mon, Thu")
      expect(schedule(unit: "weeks", weekdays: [ 1, 2, 3, 4, 5 ]).label).to eq("Every weekday")
      expect(described_class.new(every: 2, unit: "weeks", weekdays: [ 1 ]).label).to eq("Every 2 weeks on Monday")
      expect(schedule(unit: "months", days: [ 1, 15 ]).label).to eq("Monthly on the 1st and 15th")
      expect(schedule(unit: "months", days: [ -1 ]).label).to eq("Monthly on the last day")
      expect(described_class.new(every: 3, unit: "months", days: [ 1 ]).label).to eq("Every 3 months on the 1st")
      expect(schedule(unit: "months", weekdays_of_month: [ { week: 2, weekday: 1 } ]).label).to eq("Monthly on the second Monday")
      expect(schedule(unit: "months", weekdays_of_month: [ { week: 3, weekday: 6 }, { week: 1, weekday: 6 } ]).label)
        .to eq("Monthly on the first and third Saturday")
      expect(schedule(unit: "months", weekdays_of_month: [ { week: -1, weekday: 5 }, { week: 2, weekday: 1 } ]).label)
        .to eq("Monthly on the second Monday and last Friday")
      expect(schedule(unit: "years", dates: [ "04-10" ]).label).to eq("Yearly on April 10")
      expect(schedule(unit: "years", dates: [ "12-10", "04-10" ]).label).to eq("Yearly on Apr 10 and Dec 10")
    end
  end

  it "#to_rrule gives iCalendar rules" do
    expect(schedule(unit: "months", weekdays_of_month: [ { week: 2, weekday: 1 } ]).to_rrule).to eq([ "FREQ=MONTHLY;INTERVAL=1;BYDAY=2MO" ])
    expect(schedule(unit: "months", days: [ 1, 15 ]).to_rrule).to eq([ "FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1,15" ])
    expect(schedule(unit: "years", dates: [ "04-10", "12-10" ]).to_rrule)
      .to eq([ "FREQ=YEARLY;INTERVAL=1;BYMONTH=4;BYMONTHDAY=10", "FREQ=YEARLY;INTERVAL=1;BYMONTH=12;BYMONTHDAY=10" ])
  end

  describe ".presets" do
    it "offers its weekday, every 2 weeks, its day, its weekday in the month, the date, and never" do
      labels = described_class.presets(date("2027-01-11")).map(&:first)
      expect(labels).to eq([ "Every Monday", "Every 2 weeks on Monday", "Monthly on the 11th", "Monthly on the second Monday",
        "Yearly on January 11", "Never (do it once)" ])
    end

    it "offers the last day and the last weekday at the end of a month" do
      labels = described_class.presets(date("2026-12-31")).map(&:first)
      expect(labels).to include("Monthly on the last day", "Monthly on the last Thursday")
    end
  end
end
