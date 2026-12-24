require "rails_helper"

RSpec.describe "Bot check (Cloudflare Turnstile)", type: :request do
  include ActiveJob::TestHelper

  let(:ip) { "203.0.113.9" }
  let(:verdicts) { [] }
  # Good tokens, and what Cloudflare says each was given for. The API's own host in tests is
  # APP_URL's default, localhost.
  let(:issued) do
    {
      "good-token" => { "action" => "signup", "hostname" => "localhost" },
      "reset-token" => { "action" => "password_reset", "hostname" => "localhost" },
      "elsewhere-token" => { "action" => "signup", "hostname" => "copycat.example" }
    }
  end

  before do
    allow(BotCheck).to receive(:secret).and_return("turnstile-secret")
    allow(BotCheck).to receive(:siteverify) do |token, remote_ip|
      verdicts << [ token, remote_ip ]
      issued.key?(token) ? { "success" => true, **issued[token] } : { "success" => false, "error-codes" => [ "invalid-input-response" ] }
    end
  end

  after { ActionMailer::Base.deliveries.clear }

  def gql(query, variables = {})
    perform_enqueued_jobs do
      post "/graphql", params: { query:, variables: }, headers: { "REMOTE_ADDR" => ip }, as: :json
    end
    response.parsed_body
  end

  def signup(bot_check_token)
    gql(<<~GQL, { t: bot_check_token })
      mutation($t: String) { signup(email: "new@example.com", password: "long-enough-password", name: "New", botCheckToken: $t) }
    GQL
  end

  def request_reset(bot_check_token)
    gql('mutation($t: String) { requestPasswordReset(email: "person@example.com", botCheckToken: $t) }', { t: bot_check_token })
  end

  describe "signing up" do
    it "refuses without a token, with code BOT_CHECK_FAILED, and sends nothing" do
      body = signup(nil)

      expect(body.dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(ActionMailer::Base.deliveries).to be_empty
      expect(verdicts).to be_empty
    end

    it "refuses a token Cloudflare doesn't accept" do
      body = signup("bad-token")

      expect(body.dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(ActionMailer::Base.deliveries).to be_empty
    end

    it "sends the link with a good token, checked with the person's IP" do
      expect(signup("good-token").dig("data", "signup")).to eq("verificationSent" => true)

      expect(verdicts).to eq([ [ "good-token", ip ] ])
      expect(ActionMailer::Base.deliveries.last.to).to eq([ "new@example.com" ])
    end

    it "refuses a token given for another form, or on another site" do
      expect(signup("reset-token").dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(signup("elsewhere-token").dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(ActionMailer::Base.deliveries).to be_empty
    end

    it "takes the site's hostnames from TURNSTILE_HOSTNAMES when it's set" do
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("TURNSTILE_HOSTNAMES").and_return("nobutler.com, copycat.example")

      expect(signup("elsewhere-token").dig("data", "signup")).to eq("verificationSent" => true)
    end

    it "only checks success with one of Cloudflare's test secrets, which say neither action nor hostname" do
      allow(BotCheck).to receive(:secret).and_return("1x0000000000000000000000000000000AA")
      allow(BotCheck).to receive(:siteverify).and_return({ "success" => true, "hostname" => "example.com" })

      expect(signup("XXXX.DUMMY.TOKEN.XXXX").dig("data", "signup")).to eq("verificationSent" => true)
    end

    it "refuses when Cloudflare can't be reached, rather than letting everyone in" do
      allow(BotCheck).to receive(:siteverify).and_call_original
      allow(Net::HTTP).to receive(:start).and_raise(Net::OpenTimeout)

      expect(signup("good-token").dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
    end

    it "doesn't ask someone signing up from an invitation, which already proves they were invited" do
      household = create(:household)
      invitation = Invitation.create!(household:, inviter: household.owner, email: "new@example.com")

      body = gql(<<~GQL, { i: invitation.token })
        mutation($i: String) { signup(email: "new@example.com", password: "long-enough-password", name: "New", invitationToken: $i) }
      GQL

      expect(body.dig("data", "signup", "token")).to be_present
      expect(verdicts).to be_empty
    end
  end

  describe "asking for a password reset" do
    before { create(:user, email: "person@example.com") }

    it "refuses without a good token, or with one given for signing up" do
      expect(request_reset(nil).dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(request_reset("bad-token").dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(request_reset("good-token").dig("errors", 0, "extensions", "code")).to eq("BOT_CHECK_FAILED")
      expect(ActionMailer::Base.deliveries).to be_empty
    end

    it "sends the link with a good token" do
      expect(request_reset("reset-token").dig("data", "requestPasswordReset")).to be(true)
      expect(ActionMailer::Base.deliveries.last.to).to eq([ "person@example.com" ])
    end
  end

  it "is off when there's no secret key, as in development" do
    allow(BotCheck).to receive(:secret).and_return(nil)

    expect(signup(nil).dig("data", "signup")).to eq("verificationSent" => true)
  end
end
