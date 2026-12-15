require 'rails_helper'

# == Schema Information
#
# Table name: invitations
#
#  id             :bigint           not null, primary key
#  accepted_at    :datetime
#  canceled_at    :datetime
#  email          :string           not null
#  expires_at     :datetime         not null
#  token_digest   :string           not null
#  created_at     :datetime         not null
#  updated_at     :datetime         not null
#  accepted_by_id :bigint
#  household_id   :bigint           not null
#  inviter_id     :bigint           not null
#
# Indexes
#
#  index_invitations_on_accepted_by_id         (accepted_by_id)
#  index_invitations_on_household_id           (household_id)
#  index_invitations_on_inviter_id             (inviter_id)
#  index_invitations_on_token_digest           (token_digest) UNIQUE
#  index_invitations_open_per_household_email  (household_id,email) UNIQUE WHERE ((accepted_at IS NULL) AND (canceled_at IS NULL))
#
# Foreign Keys
#
#  fk_rails_...  (accepted_by_id => users.id)
#  fk_rails_...  (household_id => households.id)
#  fk_rails_...  (inviter_id => users.id)
#
RSpec.describe Invitation do
  describe ".purge_stale!" do
    let(:household) { create(:household) }
    let(:owner) { create(:user, household:, households: [ household ]) }

    def invite(email, **attrs)
      Invitation.create!(household:, inviter: owner, email:, **attrs)
    end

    it "deletes unaccepted ones over 30 days after they expired or were canceled, and keeps the rest" do
      long_expired = invite("old@example.com", expires_at: 31.days.ago)
      long_canceled = invite("canceled@example.com", canceled_at: 31.days.ago)
      recently_expired = invite("recent@example.com", expires_at: 29.days.ago)
      recently_canceled = invite("recent-cancel@example.com", canceled_at: 29.days.ago)
      pending = invite("pending@example.com")
      accepted = invite("joined@example.com", expires_at: 60.days.ago, accepted_at: 61.days.ago, accepted_by: owner)

      expect(Invitation.purge_stale!).to eq(2)

      expect(Invitation.exists?(long_expired.id)).to be(false)
      expect(Invitation.exists?(long_canceled.id)).to be(false)
      expect(Invitation.where(id: [ recently_expired, recently_canceled, pending, accepted ].map(&:id)).count).to eq(4)
    end

    it "runs from the rake task" do
      invite("old@example.com", expires_at: 31.days.ago)
      Rails.application.load_tasks unless Rake::Task.task_defined?("invitations:purge")

      expect { Rake::Task["invitations:purge"].execute }.to output(/invitations purged: 1/).to_stdout
    end
  end
end
