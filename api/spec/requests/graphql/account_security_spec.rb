require 'rails_helper'

RSpec.describe "Account security", type: :request do
  include ActiveJob::TestHelper

  let(:password) { "correct-horse-battery" }

  after { ActionMailer::Base.deliveries.clear }

  def gql(query, variables = {}, token: nil, ip: "203.0.113.7")
    headers = { "REMOTE_ADDR" => ip }
    headers["Authorization"] = "Bearer #{token}" if token
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  def signup(email, pass = password)
    perform_enqueued_jobs do
      gql("mutation($e: String!, $p: String!) { signup(email: $e, password: $p, name: \"N\") }", { e: email, p: pass })
    end
  end

  def login(email, pass = password, ip: "203.0.113.7")
    perform_enqueued_jobs do
      gql("mutation($e: String!, $p: String!) { login(email: $e, password: $p) }", { e: email, p: pass }, ip: ip)
    end
  end

  def verify(token)
    gql("mutation($t: String!) { verifyEmail(token: $t) }", { t: token })
  end

  def request_reset(email)
    perform_enqueued_jobs { gql("mutation($e: String!) { requestPasswordReset(email: $e) }", { e: email }) }
  end

  def reset(token, new_password)
    gql("mutation($t: String!, $p: String!) { resetPassword(token: $t, newPassword: $p) }", { t: token, p: new_password })
  end

  def current_email(token)
    gql("{ currentUser { email } }", token: token).dig("data", "currentUser", "email")
  end

  def link_from_last_email(path)
    ActionMailer::Base.deliveries.last.text_part.body.to_s[%r{/#{path}/(\S+)}, 1]
  end

  describe "signing up without an invitation" do
    it "emails a confirmation link instead of signing in, and the link signs in once" do
      body = signup("new@example.com")

      expect(body.dig("data", "signup")).to eq("verificationSent" => true)
      user = User.find_by(email: "new@example.com")
      expect(user).not_to be_email_verified
      expect(ActionMailer::Base.deliveries.last.subject).to eq("Confirm your email for Housemate")

      token = link_from_last_email("verify-email")
      session = verify(token).dig("data", "verifyEmail", "token")
      expect(current_email(session)).to eq("new@example.com")
      expect(user.reload).to be_email_verified
      expect(verify(token).dig("errors", 0, "message")).to match(/invalid or has expired/)
    end

    it "won't log in until the email is confirmed, and re-sends the link" do
      signup("new@example.com")
      ActionMailer::Base.deliveries.clear

      body = login("new@example.com")

      expect(body.dig("errors", 0, "message")).to match(/Confirm your email first/)
      expect(body.dig("data", "login")).to be_nil
      expect(ActionMailer::Base.deliveries.last.subject).to eq("Confirm your email for Housemate")
    end

    it "answers a registered email exactly like a new one, and emails the owner instead" do
      existing = create(:user, email: "taken@example.com", password: password)

      taken = signup("Taken@Example.com", "some-other-password")
      fresh = signup("fresh@example.com", "some-other-password")

      expect(taken).to eq(fresh)
      expect(existing.reload.authenticate(password)).to be_truthy
      expect(User.where(email: "taken@example.com").count).to eq(1)
      mail = ActionMailer::Base.deliveries.find { |m| m.to == [ "taken@example.com" ] }
      expect(mail.subject).to eq("You already have a Housemate account")
      expect(mail.text_part.body.to_s).to include("/reset-password/")
    end

    it "still shows validation errors, for new and registered emails alike" do
      create(:user, email: "taken@example.com")

      expect(signup("taken@example.com", "short").dig("errors", 0, "message")).to match(/Password is too short/)
      expect(signup("fresh@example.com", "short").dig("errors", 0, "message")).to match(/Password is too short/)
    end
  end

  describe "password reset" do
    let!(:user) { create(:user, email: "person@example.com", password: password) }

    it "returns true for any email, and only emails real accounts" do
      expect(request_reset("nobody@example.com").dig("data", "requestPasswordReset")).to be(true)
      expect(ActionMailer::Base.deliveries).to be_empty

      expect(request_reset("PERSON@example.com").dig("data", "requestPasswordReset")).to be(true)
      expect(ActionMailer::Base.deliveries.last.to).to eq([ "person@example.com" ])
    end

    it "sets the new password, signs out other sessions, and works only once" do
      old_session = AuthToken.encode(user)
      request_reset(user.email)
      token = link_from_last_email("reset-password")

      session = reset(token, "a-brand-new-password").dig("data", "resetPassword", "token")

      expect(current_email(session)).to eq(user.email)
      expect(current_email(old_session)).to be_nil
      expect(user.reload.authenticate("a-brand-new-password")).to be_truthy
      expect(reset(token, "another-new-password").dig("errors", 0, "message")).to match(/invalid or has expired/)
    end

    it "expires after 30 minutes" do
      token = user.generate_token_for(:password_reset)

      travel 31.minutes do
        expect(reset(token, "a-brand-new-password").dig("errors", 0, "message")).to match(/invalid or has expired/)
      end
    end

    it "rejects a short new password" do
      token = user.generate_token_for(:password_reset)

      expect(reset(token, "short").dig("errors", 0, "message")).to match(/Password is too short/)
    end

    it "lets the inbox owner reclaim an address someone else signed up with" do
      squatter = create(:user, :unverified, email: "victim@example.com", password: "squatters-password")
      squatter_session = AuthToken.encode(squatter)

      request_reset("victim@example.com")
      session = reset(link_from_last_email("reset-password"), "victims-own-password").dig("data", "resetPassword", "token")

      expect(current_email(session)).to eq("victim@example.com")
      expect(current_email(squatter_session)).to be_nil
      expect(squatter.reload).to be_email_verified
    end
  end

  describe "signing out other sessions" do
    let!(:user) { create(:user, password: password) }

    it "revokes every earlier token and returns a working one" do
      this_device = AuthToken.encode(user)
      other_device = AuthToken.encode(user)

      body = gql("mutation { signOutOtherSessions }", token: this_device)
      new_token = body.dig("data", "signOutOtherSessions", "token")

      expect(current_email(new_token)).to eq(user.email)
      expect(current_email(this_device)).to be_nil
      expect(current_email(other_device)).to be_nil
    end

    it "still accepts tokens issued before session versions existed" do
      legacy = JWT.encode({ user: user.id, pwd: AuthToken.fingerprint(user), exp: 1.day.from_now.to_i }, AuthToken.secret, "HS256")

      expect(current_email(legacy)).to eq(user.email)
    end

    it "issues tokens that last 14 days" do
      token = AuthToken.encode(user)

      travel 15.days do
        expect(current_email(token)).to be_nil
      end
    end
  end

  context "with a real cache" do
    around do |example|
      original = Rails.cache
      Rails.cache = ActiveSupport::Cache::MemoryStore.new
      example.run
    ensure
      Rails.cache = original
    end

    let!(:user) { create(:user, email: "person@example.com", password: password) }

    it "limits failed logins per email across many IPs, and a password reset lifts it" do
      AuthThrottle::EMAIL_LIMIT.times { |i| login("person@example.com", "wrong", ip: "198.51.100.#{i}") }

      blocked = login("person@example.com", password, ip: "192.0.2.1")
      expect(blocked.dig("errors", 0, "message")).to match(/Too many attempts/)

      reset(user.generate_token_for(:password_reset), "a-brand-new-password")
      expect(login("person@example.com", "a-brand-new-password", ip: "192.0.2.2").dig("data", "login", "token")).to be_present
    end

    it "limits per-email throttling the same for addresses without accounts" do
      AuthThrottle::EMAIL_LIMIT.times { |i| login("nobody@example.com", "wrong", ip: "198.51.100.#{i}") }

      expect(login("nobody@example.com", "wrong", ip: "192.0.2.1").dig("errors", 0, "message")).to match(/Too many attempts/)
    end

    it "caps account emails per address" do
      (AccountEmailThrottle::LIMIT + 3).times { |i| perform_enqueued_jobs { gql("mutation { requestPasswordReset(email: \"person@example.com\") }", {}, ip: "198.51.100.#{i}") } }

      expect(ActionMailer::Base.deliveries.size).to eq(AccountEmailThrottle::LIMIT)
    end
  end

  it "won't let an unverified account send invitations" do
    owner = create(:user, :unverified)
    household = create(:household, owner: owner, users: [ owner ])

    body = gql("mutation($h: ID!) { inviteToHousehold(householdId: $h, email: \"x@example.com\") { id } }",
      { h: household.id }, token: AuthToken.encode(owner))

    expect(body.dig("errors", 0, "message")).to eq("Confirm your email address before inviting people")
  end
end
