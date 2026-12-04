require 'rails_helper'

RSpec.describe RecoveryBin do
  describe ".purge_expired!" do
    let(:household) { create(:household) }

    def bin(factory, days_ago)
      travel_to(days_ago.days.ago) { create(factory, household:).tap(&:destroy!) }
    end

    it "deletes for good what's been in the bin over 30 days, and nothing else" do
      old_task = bin(:timeline_item, 31)
      old_task.timeline_item_instances.create!
      old_leftover = bin(:leftover, 31)
      recent_task = bin(:timeline_item, 29)
      recent_leftover = bin(:leftover, 29)
      live = create(:timeline_item, household:, created_at: 60.days.ago)

      expect(described_class.purge_expired!).to eq("TimelineItem" => 1, "Leftover" => 1)

      expect(TimelineItem.with_deleted.exists?(old_task.id)).to be(false)
      expect(Leftover.with_deleted.exists?(old_leftover.id)).to be(false)
      expect(TimelineItem.with_deleted.exists?(recent_task.id)).to be(true)
      expect(Leftover.with_deleted.exists?(recent_leftover.id)).to be(true)
      expect(TimelineItem.exists?(live.id)).to be(true)
    end

    it "runs from the rake task" do
      bin(:leftover, 45)
      Rails.application.load_tasks unless Rake::Task.task_defined?("recovery_bin:purge")

      expect { Rake::Task["recovery_bin:purge"].execute }.to output(/purged: 0 timeline items, 1 leftover/).to_stdout
    end
  end
end
