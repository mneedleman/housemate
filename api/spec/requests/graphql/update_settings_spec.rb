require 'rails_helper'

RSpec.describe "GraphQL updateSettings", type: :request do
  let!(:user) { create(:user) }

  def gql(query, variables = {}, token: AuthToken.encode(user))
    headers = token ? { "Authorization" => "Bearer #{token}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  let(:mutation) { "mutation($d: Boolean) { updateSettings(dynamicItemColors: $d) { dynamicItemColors } }" }

  it "is off by default and shows on currentUser" do
    expect(gql("{ currentUser { dynamicItemColors } }").dig("data", "currentUser", "dynamicItemColors")).to be(false)
  end

  it "turns dynamic item colors on and off" do
    expect(gql(mutation, { d: true }).dig("data", "updateSettings", "dynamicItemColors")).to be(true)
    expect(user.reload.dynamic_item_colors).to be(true)

    expect(gql(mutation, { d: false }).dig("data", "updateSettings", "dynamicItemColors")).to be(false)
    expect(user.reload.dynamic_item_colors).to be(false)
  end

  it "leaves settings alone when an argument is null or omitted" do
    user.update!(dynamic_item_colors: true)

    gql(mutation, { d: nil })
    gql("mutation { updateSettings { dynamicItemColors } }")

    expect(user.reload.dynamic_item_colors).to be(true)
  end

  it "does nothing when signed out" do
    expect(gql(mutation, { d: true }, token: nil).dig("data", "updateSettings")).to be_nil
    expect(user.reload.dynamic_item_colors).to be(false)
  end

  describe "name" do
    let(:name_mutation) { "mutation($n: String) { updateSettings(name: $n) { name } }" }

    before { user.update!(name: "Alex") }

    it "changes it, trimmed" do
      expect(gql(name_mutation, { n: "  Alex Rivera " }).dig("data", "updateSettings", "name")).to eq("Alex Rivera")
      expect(user.reload.name).to eq("Alex Rivera")
    end

    it "refuses a blank name" do
      expect(gql(name_mutation, { n: "   " }).dig("errors", 0, "message")).to eq("Enter your name")
      expect(user.reload.name).to eq("Alex")
    end

    it "refuses one over 100 characters" do
      expect(gql(name_mutation, { n: "a" * 101 }).dig("errors", 0, "message")).to match(/too long/)
      expect(user.reload.name).to eq("Alex")
    end

    it "leaves it alone when omitted, even if they never set one" do
      user.update!(name: nil)

      expect(gql(mutation, { d: true }).dig("data", "updateSettings", "dynamicItemColors")).to be(true)
      expect(user.reload.name).to be_nil
    end

    it "tells their households so housemates see it" do
      household = create(:household, owner: user)
      household.users << user

      expect { gql(name_mutation, { n: "Sam" }) }
        .to have_broadcasted_to("household:#{household.id}").with(changed: "households")
        .and have_broadcasted_to("household:#{household.id}").with(changed: "timelineItems")
    end

    it "tells no one when it's unchanged" do
      household = create(:household, owner: user)
      household.users << user

      expect { gql(name_mutation, { n: "Alex" }) }.not_to have_broadcasted_to("household:#{household.id}")
    end
  end

  describe "the reminders prompt" do
    let(:dismiss) { "mutation($d: Boolean) { updateSettings(dismissRemindersPrompt: $d) { remindersPromptDismissed } }" }

    it "shows until it's dismissed, then stays dismissed" do
      expect(gql("{ currentUser { remindersPromptDismissed } }").dig("data", "currentUser", "remindersPromptDismissed")).to be(false)

      expect(gql(dismiss, { d: true }).dig("data", "updateSettings", "remindersPromptDismissed")).to be(true)
      expect(user.reload.reminders_prompt_dismissed_at).to be_present
    end

    it "keeps the first dismissal's time" do
      first = 2.days.ago.change(usec: 0)
      user.update!(reminders_prompt_dismissed_at: first)

      gql(dismiss, { d: true })

      expect(user.reload.reminders_prompt_dismissed_at).to eq(first)
    end

    it "can't be brought back" do
      user.update!(reminders_prompt_dismissed_at: Time.current)

      expect(gql(dismiss, { d: false }).dig("data", "updateSettings", "remindersPromptDismissed")).to be(true)
    end

    it "says whether any of their devices gets push" do
      has_push = -> { gql("{ currentUser { hasPushSubscription } }").dig("data", "currentUser", "hasPushSubscription") }
      expect(has_push.call).to be(false)

      create(:user).push_subscriptions.create!(endpoint: "https://fcm.googleapis.com/fcm/send/theirs", p256dh: "key", auth: "secret")
      expect(has_push.call).to be(false)

      user.push_subscriptions.create!(endpoint: "https://fcm.googleapis.com/fcm/send/mine", p256dh: "key", auth: "secret")
      expect(has_push.call).to be(true)
    end

    it "isn't shown for housemates" do
      household = create(:household, owner: user)
      housemate = create(:user, reminders_prompt_dismissed_at: Time.current)
      household.users << [ user, housemate ]
      members = gql("{ households { users { id remindersPromptDismissed hasPushSubscription } } }")
        .dig("data", "households", 0, "users")

      expect(members.find { |m| m["id"] == housemate.id.to_s }).to include(
        "remindersPromptDismissed" => nil, "hasPushSubscription" => nil
      )
    end
  end
end
