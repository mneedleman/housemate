# == Schema Information
#
# Table name: timeline_items
#
#  id                :bigint           not null, primary key
#  body              :text
#  deleted_at        :datetime
#  frequency_unit    :integer          default("days")
#  frequency_value   :integer
#  last_completed_at :datetime
#  next_due_at       :datetime
#  private           :boolean          default(FALSE), not null
#  title             :string           not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  assignee_id       :bigint
#  household_id      :bigint           not null
#  user_id           :bigint
#
# Indexes
#
#  index_timeline_items_on_assignee_id   (assignee_id)
#  index_timeline_items_on_deleted_at    (deleted_at)
#  index_timeline_items_on_household_id  (household_id)
#  index_timeline_items_on_user_id       (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (assignee_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (user_id => users.id)
#
require 'rails_helper'

RSpec.describe TimelineItem, type: :model do
  let(:weekly) { { frequency_value: 1, frequency_unit: :weeks } }

  it "is not due until it's done once or given a due date" do
    expect(create(:timeline_item, **weekly).next_due_at).to be_nil
  end

  it "is first due one interval after it was last done" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 17))
  end

  it "keeps a first due date chosen at creation" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10), next_due_at: Time.utc(2026, 1, 12))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 12))
  end

  it "schedules the next due date when completed" do
    item = create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12))

    travel_to(Time.utc(2026, 1, 14, 9)) { item.complete! }

    expect(item.reload.next_due_at).to eq(Time.utc(2026, 1, 21, 9))
  end

  it "reschedules when the frequency changes" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    item.update!(frequency_value: 3, frequency_unit: :days)

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 13))
  end

  it "keeps the due date when only the last-done date changes" do
    item = create(:timeline_item, **weekly, last_completed_at: Time.utc(2026, 1, 10))

    item.update!(last_completed_at: Time.utc(2026, 1, 12))

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 17))
  end

  it "keeps a chosen due date when the frequency changes before it's ever done" do
    item = create(:timeline_item, **weekly, next_due_at: Time.utc(2026, 1, 12))

    item.update!(frequency_value: 2)

    expect(item.next_due_at).to eq(Time.utc(2026, 1, 12))
  end

  it "has nothing due after completion without a frequency" do
    item = create(:timeline_item, next_due_at: Time.utc(2026, 1, 12))

    item.complete!

    expect(item.next_due_at).to be_nil
  end
end
