require 'rails_helper'

# == Schema Information
#
# Table name: rotations
#
#  id               :bigint           not null, primary key
#  completion_count :integer          default(0), not null
#  current_index    :integer          default(0), not null
#  user_ids         :integer          default([]), not null, is an Array
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  timeline_item_id :bigint           not null
#
# Indexes
#
#  index_rotations_on_timeline_item_id  (timeline_item_id) UNIQUE
#  index_rotations_on_user_ids          (user_ids) USING gin
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#
RSpec.describe Rotation, type: :model do
  let(:household) { create(:household) }
  let(:ann) { create(:user, name: "Ann") }
  let(:ben) { create(:user, name: "Ben") }
  let(:cat) { create(:user, name: "Cat") }
  let(:item) { create(:timeline_item, household:, user: ann, schedule: { "every" => 1, "unit" => "weeks" }) }

  before { household.users << ann << ben << cat }

  describe "#rotate_between!" do
    it "starts with the first person and assigns it to them" do
      item.rotate_between!([ ann.id, ben.id ])

      expect(item.reload.assignee).to eq(ann)
      expect(item.rotation).to have_attributes(user_ids: [ ann.id, ben.id ], current_index: 0)
    end

    it "starts with whoever it's already assigned to" do
      item.update!(assignee: ben)
      item.rotate_between!([ ann.id, ben.id, cat.id ])

      expect(item.reload.assignee).to eq(ben)
      expect(item.rotation.current_index).to eq(1)
    end

    it "changes an existing rotation" do
      item.rotate_between!([ ann.id, ben.id ])
      item.rotate_between!([ cat.id, ann.id ])

      expect(item.reload.rotation.user_ids).to eq([ cat.id, ann.id ])
      expect(item.assignee).to eq(ann)
      expect(described_class.count).to eq(1)
    end

    it "stops with an empty list, leaving it with whoever has it" do
      item.rotate_between!([ ann.id, ben.id ])
      item.rotate_between!([])

      expect(item.reload.rotation).to be_nil
      expect(item.assignee).to eq(ann)
    end

    it "needs two different people" do
      expect { item.rotate_between!([ ann.id ]) }.to raise_error(ActiveRecord::RecordInvalid, /at least two/)
      expect { item.rotate_between!([ ann.id, ann.id ]) }.to raise_error(ActiveRecord::RecordInvalid, /at least two/)
    end

    it "refuses anyone outside the household" do
      expect { item.rotate_between!([ ann.id, create(:user).id ]) }
        .to raise_error(ActiveRecord::RecordInvalid, /member of the household/)
    end

    it "refuses a private task" do
      item.update!(private: true)

      expect { item.rotate_between!([ ann.id, ben.id ]) }.to raise_error(ActiveRecord::RecordInvalid, /private/)
    end
  end

  describe "completing" do
    before { item.rotate_between!([ ann.id, ben.id, cat.id ]) }

    it "passes it to the next person, back to the first after the last" do
      expect { item.complete! }.to change { item.assignee }.from(ann).to(ben)
      item.complete!
      item.complete!

      expect(item.reload.assignee).to eq(ann)
      expect(item.rotation.reload.completion_count).to eq(3)
    end

    it "hands it back when the completion is undone" do
      before = { last_completed_at: item.last_completed_at, next_due_at: item.next_due_at }
      item.complete!
      item.undo_complete!(completed_at: item.last_completed_at, **before)

      expect(item.reload.assignee).to eq(ann)
      expect(item.rotation).to have_attributes(current_index: 0, completion_count: 0)
    end
  end

  describe "assigning it by hand" do
    before { item.rotate_between!([ ann.id, ben.id, cat.id ]) }

    it "makes it the turn of someone in the rotation" do
      item.update!(assignee: cat)
      item.complete!

      expect(item.reload.assignee).to eq(ann)
    end

    it "refuses someone outside the rotation, or nobody" do
      dee = create(:user).tap { |user| household.users << user }

      expect { item.update!(assignee: dee) }.to raise_error(ActiveRecord::RecordInvalid, /rotation/)
      expect { item.update!(assignee: nil) }.to raise_error(ActiveRecord::RecordInvalid, /rotation/)
    end
  end

  it "ends when the task is made private" do
    item.rotate_between!([ ann.id, ben.id ])
    item.update!(private: true)

    expect(item.reload.rotation).to be_nil
    expect(item.assignee).to be_nil
  end

  it "is kept while the task is in the recovery bin, and goes when it's deleted for good" do
    item.rotate_between!([ ann.id, ben.id ])

    item.destroy!
    expect(described_class.count).to eq(1)
    item.restore_from_bin!
    expect(item.reload.rotation.user_ids).to eq([ ann.id, ben.id ])

    item.really_destroy!
    expect(described_class.count).to eq(0)
  end

  describe "someone leaving the household" do
    it "passes their turn to whoever's next" do
      item.rotate_between!([ ann.id, ben.id, cat.id ])
      item.update!(assignee: ben)

      household.users.delete(ben)

      expect(item.reload.assignee).to eq(cat)
      expect(item.rotation).to have_attributes(user_ids: [ ann.id, cat.id ], current_index: 1)
    end

    it "keeps it with whoever has it when it wasn't their turn" do
      item.rotate_between!([ ann.id, ben.id, cat.id ])
      item.update!(assignee: cat)

      household.users.delete(ann)

      expect(item.reload.assignee).to eq(cat)
      expect(item.rotation).to have_attributes(user_ids: [ ben.id, cat.id ], current_index: 1)
    end

    it "wraps around when the last person in line leaves on their turn" do
      item.rotate_between!([ ann.id, ben.id, cat.id ])
      item.update!(assignee: cat)

      household.users.delete(cat)

      expect(item.reload.assignee).to eq(ann)
    end

    it "ends the rotation with one person left, who keeps the task" do
      item.rotate_between!([ ann.id, ben.id ])

      household.users.delete(ann)

      expect(item.reload.rotation).to be_nil
      expect(item.assignee).to eq(ben)
    end

    it "includes tasks in the recovery bin" do
      item.rotate_between!([ ann.id, ben.id, cat.id ])
      item.destroy!

      household.users.delete(ann)

      expect(described_class.find_by(timeline_item_id: item.id).user_ids).to eq([ ben.id, cat.id ])
    end
  end

  it "passes their turn on when someone deletes their account" do
    item.rotate_between!([ ann.id, ben.id, cat.id ])
    household.update!(owner: ben)

    ann.destroy_account!

    expect(item.reload.assignee).to eq(ben)
    expect(item.rotation.user_ids).to eq([ ben.id, cat.id ])
  end
end
