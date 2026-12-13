require 'rails_helper'

RSpec.describe Suggestions do
  def with_setting(value)
    original = ENV.fetch("SUGGESTIONS", nil)
    ENV["SUGGESTIONS"] = value
    yield
  ensure
    ENV["SUGGESTIONS"] = original
  end

  describe ".mode" do
    it "takes the setting whatever its case or spaces" do
      with_setting(" On ") { expect(described_class.mode).to eq("on") }
      with_setting("OFF") { expect(described_class.mode).to eq("off") }
    end

    it "treats a setting it doesn't know as shadow, so nobody sees them by mistake" do
      with_setting("true") { expect(described_class.mode).to eq("shadow") }
    end

    it "defaults to on outside production" do
      with_setting(nil) { expect(described_class.mode).to eq("on") }
    end
  end

  describe ".warn_if_unknown_mode" do
    before do
      allow(Rails.logger).to receive(:warn)
      allow(Sentry).to receive(:capture_message)
    end

    it "warns about a setting it doesn't know" do
      with_setting("shadwo") { described_class.warn_if_unknown_mode }

      expect(Rails.logger).to have_received(:warn).with(/SUGGESTIONS="shadwo" isn't one of on, shadow, off/)
      expect(Sentry).to have_received(:capture_message).with(/shadwo/, level: :warning)
    end

    it "says nothing about a known setting, or none" do
      with_setting("Shadow") { described_class.warn_if_unknown_mode }
      with_setting(nil) { described_class.warn_if_unknown_mode }

      expect(Rails.logger).not_to have_received(:warn)
      expect(Sentry).not_to have_received(:capture_message)
    end
  end
end
