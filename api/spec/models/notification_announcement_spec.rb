require "rails_helper"

RSpec.describe "Notification.announce!" do
  include ActiveJob::TestHelper

  let!(:adult) { create(:user) }
  let!(:unverified) { create(:user, :unverified) }
  let!(:kid) { create(:user, :child) }

  def announce(**options)
    Notification.announce!(key: "new-logo", message: "No Butler has a new logo.", **options)
  end

  it "sends every adult the message, but not kids, who can't sign in" do
    expect(announce).to eq(2)
    expect(Notification.where(kind: "announcement").pluck(:user_id)).to contain_exactly(adult.id, unverified.id)
    expect(adult.notifications.last.message).to eq("No Butler has a new logo.")
  end

  it "only reaches people who don't have it yet when run again" do
    announce
    newcomer = create(:user)
    expect(announce).to eq(1)
    expect(Notification.where(kind: "announcement").pluck(:user_id)).to contain_exactly(adult.id, unverified.id, newcomer.id)
  end

  it "treats a different key as a different announcement" do
    announce
    expect(Notification.announce!(key: "other", message: "Something else")).to eq(2)
  end

  it "counts without sending on a dry run" do
    expect(announce(dry_run: true)).to eq(2)
    expect(Notification.where(kind: "announcement")).to be_empty
  end

  it "pushes with the title and link given, or defaults" do
    announce(title: "New look", url: "/households")
    expect(adult.notifications.last.push_payload).to include(title: "New look", body: "No Butler has a new logo.", url: "/households")

    Notification.announce!(key: "plain", message: "Hello")
    expect(adult.notifications.newest_first.first.push_payload).to include(title: "No Butler", url: "/dashboard")
  end

  it "is pushed unless told not to" do
    expect { announce }.to have_enqueued_job(PushNotificationJob).exactly(2).times
    expect { Notification.announce!(key: "quiet", message: "Hi", push: false) }.not_to have_enqueued_job(PushNotificationJob)
  end

  it "needs a key and a message, and a link inside the app" do
    expect { Notification.announce!(key: "", message: "Hi") }.to raise_error(ArgumentError)
    expect { Notification.announce!(key: "k", message: " ") }.to raise_error(ArgumentError)
    expect { announce(url: "https://example.com") }.to raise_error(ArgumentError, /page in the app/)
    expect { announce(url: "//example.com") }.to raise_error(ArgumentError, /page in the app/)
  end

  describe "the rake task" do
    before { Rails.application.load_tasks unless Rake::Task.task_defined?("notifications:announce") }

    around do |example|
      keys = %w[KEY MESSAGE TITLE URL PUSH DRY_RUN]
      saved = ENV.to_h.slice(*keys)
      example.run
    ensure
      keys.each { |key| ENV[key] = saved[key] }
    end

    it "sends it" do
      ENV.update("KEY" => "new-logo", "MESSAGE" => "No Butler has a new logo.", "TITLE" => "New look")
      expect { Rake::Task["notifications:announce"].execute }.to output(/announcement new-logo: sent to 2 people/).to_stdout
      expect(adult.notifications.last.push_payload[:title]).to eq("New look")
    end

    it "counts on a dry run" do
      ENV.update("KEY" => "new-logo", "MESSAGE" => "Hi", "DRY_RUN" => "1")
      expect { Rake::Task["notifications:announce"].execute }.to output(/would go to 2 people \(dry run/).to_stdout
      expect(Notification.count).to eq(0)
    end

    it "stops without a key or message" do
      ENV.update("KEY" => "new-logo", "MESSAGE" => "")
      expect { Rake::Task["notifications:announce"].execute }.to raise_error(SystemExit).and output(/Set KEY and MESSAGE/).to_stderr
    end
  end
end
