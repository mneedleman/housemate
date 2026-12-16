require 'rails_helper'

RSpec.describe "GraphQL push notifications and reminder settings", type: :request do
  let!(:user) { create(:user) }
  let(:endpoint) { "https://fcm.googleapis.com/fcm/send/abc123" }

  def gql(query, variables = {}, as: user)
    headers = as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  def subscribe(endpoint: self.endpoint, as: user)
    gql("mutation($e: String!) { subscribeToPush(endpoint: $e, p256dh: \"key\", auth: \"secret\") }", { e: endpoint }, as:)
  end

  describe "reminder settings" do
    let(:mutation) { "mutation($h: Int, $z: String) { updateSettings(notificationHour: $h, timeZone: $z) { notificationHour timeZone } }" }

    it "defaults to 9am, with no time zone yet" do
      expect(gql("{ currentUser { notificationHour timeZone } }").dig("data", "currentUser"))
        .to eq("notificationHour" => 9, "timeZone" => nil)
    end

    it "sets the hour and time zone" do
      expect(gql(mutation, { h: 18, z: "Europe/Berlin" }).dig("data", "updateSettings"))
        .to eq("notificationHour" => 18, "timeZone" => "Europe/Berlin")
    end

    describe "following the device" do
      let(:sync) { "mutation($d: String) { updateSettings(deviceTimeZone: $d) { timeZone timeZoneManual } }" }
      let(:choose) do
        "mutation($z: String, $m: Boolean) { updateSettings(timeZone: $z, timeZoneManual: $m) { timeZone timeZoneManual } }"
      end

      it "takes the device's time zone until one is chosen by hand" do
        expect(gql(sync, { d: "America/New_York" }).dig("data", "updateSettings"))
          .to eq("timeZone" => "America/New_York", "timeZoneManual" => false)
        gql(sync, { d: "Europe/London" })
        expect(user.reload.time_zone).to eq("Europe/London")
      end

      it "keeps a time zone chosen by hand, whatever devices report" do
        gql(choose, { z: "Asia/Tokyo", m: true })
        gql(sync, { d: "America/New_York" })

        expect(user.reload).to have_attributes(time_zone: "Asia/Tokyo", time_zone_manual: true)
      end

      it "follows the device again once switched back to automatic" do
        gql(choose, { z: "Asia/Tokyo", m: true })
        gql(choose, { z: "America/Chicago", m: false })
        gql(sync, { d: "America/Denver" })

        expect(user.reload).to have_attributes(time_zone: "America/Denver", time_zone_manual: false)
      end

      it "refuses a time zone it doesn't know" do
        expect(gql(sync, { d: "Mars/Olympus" })["errors"]).to be_present
        expect(user.reload.time_zone).to be_nil
      end
    end

    it "refuses hours and time zones that don't exist" do
      expect(gql(mutation, { h: 24 })["errors"].first["message"]).to match(/Notification hour/)
      expect(gql(mutation, { z: "Mars/Olympus" })["errors"].first["message"]).to match(/time zone/)
      expect(user.reload).to have_attributes(notification_hour: 9, time_zone: nil)
    end
  end

  describe "overdue notice settings" do
    let(:mutation) do
      "mutation($a: Boolean, $b: Boolean) { updateSettings(notifyOverdue1Day: $a, notifyOverdue5Days: $b) { notifyOverdue1Day notifyOverdue5Days } }"
    end

    it "are both on by default" do
      expect(gql("{ currentUser { notifyOverdue1Day notifyOverdue5Days } }").dig("data", "currentUser"))
        .to eq("notifyOverdue1Day" => true, "notifyOverdue5Days" => true)
    end

    it "turn off separately" do
      expect(gql(mutation, { a: false }).dig("data", "updateSettings"))
        .to eq("notifyOverdue1Day" => false, "notifyOverdue5Days" => true)
      expect(gql(mutation, { b: false }).dig("data", "updateSettings"))
        .to eq("notifyOverdue1Day" => false, "notifyOverdue5Days" => false)
    end
  end

  describe "subscribing a device" do
    it "saves it, and unsubscribing removes it" do
      expect(subscribe.dig("data", "subscribeToPush")).to be(true)
      expect(user.push_subscriptions.sole).to have_attributes(endpoint:, p256dh: "key", auth: "secret")

      gql("mutation($e: String!) { unsubscribeFromPush(endpoint: $e) }", { e: endpoint })
      expect(user.push_subscriptions).to be_empty
    end

    it "moves the device to whoever signs in there next" do
      other = create(:user)
      subscribe
      subscribe(as: other)

      expect(PushSubscription.sole.user).to eq(other)
    end

    it "only accepts the browsers' push services" do
      %w[https://evil.example.com/push http://fcm.googleapis.com/x https://fcm.googleapis.com.evil.com/x].each do |bad|
        expect(subscribe(endpoint: bad)["errors"].first["message"]).to match(/push service/)
      end
      expect(subscribe(endpoint: "https://web.push.apple.com/abc").dig("data", "subscribeToPush")).to be(true)
    end

    it "can't unsubscribe someone else's device" do
      subscribe(as: create(:user))
      gql("mutation($e: String!) { unsubscribeFromPush(endpoint: $e) }", { e: endpoint })

      expect(PushSubscription.count).to eq(1)
    end

    it "needs signing in" do
      expect(subscribe(as: nil)["errors"]).to be_present
    end
  end

  describe "phones with the native app" do
    let(:token) { "ExponentPushToken[abc_123-XYZ]" }
    let(:register) { "mutation($t: String!, $p: String!) { registerNativePushToken(token: $t, platform: $p) }" }
    let(:unregister) { "mutation($t: String!) { unregisterNativePushToken(token: $t) }" }
    let(:notification) do
      Notification.create!(user:, household: create(:household), kind: "task_overdue",
        params: { task_title: "Mop", household_name: "Home", days: -1 })
    end

    it "registers a phone, which counts as push on, and unregisters it" do
      expect(gql(register, { t: token, p: "ios" }).dig("data", "registerNativePushToken")).to be(true)
      expect(user.native_push_tokens.sole).to have_attributes(token:, platform: "ios")
      expect(gql("{ currentUser { hasPushSubscription } }").dig("data", "currentUser", "hasPushSubscription")).to be(true)

      gql(unregister, { t: token })
      expect(user.native_push_tokens).to be_empty
    end

    it "moves the phone to whoever signs in there next" do
      gql(register, { t: token, p: "android" })
      gql(register, { t: token, p: "android" }, as: other = create(:user))

      expect(NativePushToken.sole.user).to eq(other)
    end

    it "only accepts Expo push tokens and known platforms" do
      expect(gql(register, { t: "https://evil.example.com", p: "ios" })["errors"].first["message"]).to match(/Expo push token/)
      expect(gql(register, { t: token, p: "windows" })["errors"]).to be_present
      expect(NativePushToken.count).to eq(0)
    end

    it "can't unregister someone else's phone" do
      gql(register, { t: token, p: "ios" }, as: create(:user))
      gql(unregister, { t: token })

      expect(NativePushToken.count).to eq(1)
    end

    it "sends notifications through Expo, without the browsers' VAPID keys, and drops phones that are gone" do
      gql(register, { t: token, p: "ios" })
      gql(register, { t: "ExponentPushToken[gone]", p: "android" })
      sent = nil
      allow(ExpoPush).to receive(:send_messages) { |messages| sent = messages; [ "ExponentPushToken[gone]" ] }

      PushNotificationJob.perform_now(notification)

      expect(sent.map { |m| m[:to] }).to contain_exactly(token, "ExponentPushToken[gone]")
      expect(sent.first).to include(title: "Overdue", body: "“Mop” in Home is 1 day overdue.", data: { url: "/timeline" })
      expect(NativePushToken.pluck(:token)).to eq([ token ])
    end

    it "reads Expo's tickets for phones it can no longer reach" do
      body = { data: [ { status: "ok", id: "1" }, { status: "error", details: { error: "DeviceNotRegistered" } } ] }.to_json
      response = Net::HTTPOK.new("1.1", "200", "OK")
      allow(response).to receive(:body).and_return(body)
      allow(ExpoPush).to receive(:post).and_return(response)

      expect(ExpoPush.send_messages([ { to: "ExponentPushToken[a]" }, { to: "ExponentPushToken[b]" } ])).to eq([ "ExponentPushToken[b]" ])
    end
  end

  describe "sending" do
    let(:household) { create(:household) }
    let(:notification) do
      Notification.create!(user:, household:, kind: "task_overdue", params: { task_title: "Mop", household_name: "Home", days: -1 })
    end

    around do |example|
      env = { "VAPID_PUBLIC_KEY" => "pub", "VAPID_PRIVATE_KEY" => "priv" }
      old = env.keys.to_h { |k| [ k, ENV[k] ] }
      env.each { |k, v| ENV[k] = v }
      example.run
    ensure
      old.each { |k, v| ENV[k] = v }
    end

    it "pushes to every device the recipient subscribed" do
      subscribe
      subscribe(endpoint: "https://updates.push.services.mozilla.com/wpush/v2/x")
      sent = []
      allow(WebPush).to receive(:payload_send) { |**args| sent << args }

      PushNotificationJob.perform_now(notification)

      expect(sent.map { |args| args[:endpoint] }).to contain_exactly(endpoint, "https://updates.push.services.mozilla.com/wpush/v2/x")
      expect(JSON.parse(sent.first[:message])).to include(
        "title" => "Overdue", "body" => "“Mop” in Home is 1 day overdue.", "url" => "/timeline"
      )
    end

    it "drops devices the push service says are gone" do
      subscribe
      response = instance_double(Net::HTTPGone, body: "")
      allow(WebPush).to receive(:payload_send).and_raise(WebPush::ExpiredSubscription.new(response, "fcm.googleapis.com"))

      PushNotificationJob.perform_now(notification)

      expect(PushSubscription.count).to eq(0)
    end

    it "sends a test notification to the bell and to push" do
      mutation = "mutation { sendTestNotification }"

      expect { gql(mutation) }.to have_enqueued_job(PushNotificationJob)
      expect(user.notifications.sole).to have_attributes(kind: "test", read?: false)
      expect(user.notifications.sole.push_payload).to include(title: "Test notification", url: "/dashboard")

      expect(gql(mutation)["errors"].first["message"]).to match(/just sent one/)
      travel 11.seconds
      expect(gql(mutation).dig("data", "sendTestNotification")).to be(true)
    end

    it "is enqueued for every new notification" do
      expect { notification }.to have_enqueued_job(PushNotificationJob)
    end

    it "reports the server's key, only when push is set up" do
      expect(gql("{ webPushPublicKey }").dig("data", "webPushPublicKey")).to eq("pub")
      ENV["VAPID_PRIVATE_KEY"] = nil
      expect(gql("{ webPushPublicKey }").dig("data", "webPushPublicKey")).to be_nil
    end
  end
end
