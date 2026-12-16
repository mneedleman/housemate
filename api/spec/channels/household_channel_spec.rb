require 'rails_helper'

RSpec.describe HouseholdChannel, type: :channel do
  let(:home) { create(:household) }
  let(:user) { create(:user, household: home, households: [ home ]) }

  before { stub_connection current_user: user }

  it "streams a household the user belongs to" do
    subscribe(household_id: home.id)

    expect(subscription).to be_confirmed
    expect(subscription).to have_stream_from("household:#{home.id}")
  end

  it "rejects a household the user isn't in" do
    subscribe(household_id: create(:household).id)

    expect(subscription).to be_rejected
  end

  describe "each message" do
    let(:message) { { "changed" => "timelineItems" } }

    before { subscribe(household_id: home.id) }

    it "is passed on while the user is a member" do
      subscription.send(:relay, home.id, message)

      expect(transmissions.last).to eq(message)
      expect(subscription).to have_stream_from("household:#{home.id}")
    end

    it "isn't passed on once they've been removed, and the stream stops" do
      home.users.delete(user)
      subscription.send(:relay, home.id, message)

      expect(transmissions).to be_empty
      expect(subscription).not_to have_stream_from("household:#{home.id}")
    end

    it "isn't passed on once the household has been deleted" do
      home.destroy!
      subscription.send(:relay, home.id, message)

      expect(transmissions).to be_empty
    end
  end
end

RSpec.describe "Household change broadcasts" do
  let(:home) { create(:household) }
  let(:stream) { "household:#{home.id}" }

  it "announces task creates, edits and deletes" do
    item = nil
    expect { item = create(:timeline_item, household: home) }
      .to have_broadcasted_to(stream).with(changed: "timelineItems")
    expect { item.complete! }.to have_broadcasted_to(stream).with(changed: "timelineItems")
    expect { item.destroy! }.to have_broadcasted_to(stream).with(changed: "timelineItems")
  end

  it "announces leftover creates, edits and deletes" do
    leftover = nil
    expect { leftover = create(:leftover, household: home) }.to have_broadcasted_to(stream).with(changed: "leftovers")
    expect { leftover.update!(name: "Stew") }.to have_broadcasted_to(stream).with(changed: "leftovers")
    expect { leftover.destroy! }.to have_broadcasted_to(stream).with(changed: "leftovers")
  end

  it "tells the old household when a leftover moves" do
    leftover = create(:leftover, household: home)

    expect { leftover.update!(household: create(:household)) }.to have_broadcasted_to(stream)
  end

  it "doesn't announce anything when the save is rolled back" do
    expect do
      ActiveRecord::Base.transaction do
        create(:leftover, household: home)
        raise ActiveRecord::Rollback
      end
    end.not_to have_broadcasted_to(stream)
  end
end
