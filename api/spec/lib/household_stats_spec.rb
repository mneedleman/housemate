require 'rails_helper'

RSpec.describe HouseholdStats do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:ben) { create(:user, name: "Ben") }
  let(:now) { Time.utc(2026, 12, 14, 12) }
  let(:bins) { create(:timeline_item, household:, user: ann, title: "Bins", time_zone: "UTC", next_due_at: Time.utc(2026, 12, 1)) }
  let(:dishes) { create(:timeline_item, household:, user: ann, title: "Dishes", time_zone: "UTC", next_due_at: Time.utc(2026, 12, 1)) }

  before { household.users << ann << ben }

  def record(item, by:, due:, **attributes)
    TimelineItemInstance.create!(timeline_item: item, user: by, scheduled_for: due, **attributes)
  end

  subject(:stats) { described_class.new(household:, viewer: ann, days: 30, now:) }

  it "counts who did what, and how much was on time" do
    record(bins, by: ann, due: Time.utc(2026, 12, 1), completed_at: Time.utc(2026, 12, 1, 20))
    record(bins, by: ben, due: Time.utc(2026, 12, 8), completed_at: Time.utc(2026, 12, 10))
    record(dishes, by: ben, due: Time.utc(2026, 12, 2), completed_at: Time.utc(2026, 12, 2))
    record(dishes, by: ann, due: Time.utc(2026, 12, 3), skipped_at: Time.utc(2026, 12, 3))
    # Before the period
    record(dishes, by: ann, due: Time.utc(2026, 10, 1), completed_at: Time.utc(2026, 10, 1))

    expect(stats).to have_attributes(done: 3, done_on_time: 2, done_with_due_date: 3)
    expect(stats.people.map { |person| [ person.user, person.done, person.done_on_time, person.skipped ] })
      .to eq([ [ ben, 2, 1, 0 ], [ ann, 1, 1, 1 ] ])
    expect(stats.people.first.share).to be_within(0.001).of(2.0 / 3)
    expect(stats.tasks.map { |task| [ task.task.title, task.done, task.skipped ] }).to eq([ [ "Bins", 2, 0 ], [ "Dishes", 1, 1 ] ])
  end

  it "leaves out housemates' private tasks, and deleted tasks from the task list but not people's counts" do
    secret = create(:timeline_item, household:, user: ben, private: true)
    record(secret, by: ben, due: nil, completed_at: Time.utc(2026, 12, 5))
    record(bins, by: ben, due: nil, completed_at: Time.utc(2026, 12, 5))
    bins.destroy!

    expect(stats.done).to eq(1)
    expect(stats.people.find { |person| person.user == ben }.done).to eq(1)
    expect(stats.tasks).to be_empty
    expect(described_class.new(household:, viewer: ben, days: 30, now:).done).to eq(2)
  end

  it "only takes the periods it offers" do
    expect { described_class.new(household:, viewer: ann, days: 12) }.to raise_error(ArgumentError)
  end
end
