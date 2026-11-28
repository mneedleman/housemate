require 'rails_helper'

RSpec.describe "GraphQL changePassword", type: :request do
  let(:password) { "correct-horse-battery" }
  let!(:user) { create(:user, password: password) }
  let!(:token) { AuthToken.encode(user) }

  def gql(query, variables = {}, token: nil)
    headers = token ? { "Authorization" => "Bearer #{token}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  def change_password(current, new_password, token: self.token)
    gql(
      "mutation($c: String!, $n: String!) { changePassword(currentPassword: $c, newPassword: $n) }",
      { c: current, n: new_password },
      token: token
    )
  end

  def current_email(token)
    gql("{ currentUser { email } }", token: token).dig("data", "currentUser", "email")
  end

  it "changes the password, returns a working token, and signs out other sessions" do
    other_session = AuthToken.encode(user)

    new_token = change_password(password, "a-brand-new-password").dig("data", "changePassword", "token")

    expect(user.reload.authenticate("a-brand-new-password")).to be_truthy
    expect(current_email(new_token)).to eq(user.email)
    expect(current_email(token)).to be_nil
    expect(current_email(other_session)).to be_nil
  end

  it "rejects a wrong current password" do
    body = change_password("wrong-password", "a-brand-new-password")

    expect(body.dig("errors", 0, "message")).to eq("Your current password is incorrect")
    expect(user.reload.authenticate(password)).to be_truthy
    expect(current_email(token)).to eq(user.email)
  end

  it "rejects a new password that's too short" do
    body = change_password(password, "short")

    expect(body.dig("errors", 0, "message")).to match(/Password is too short/)
    expect(user.reload.authenticate(password)).to be_truthy
  end

  it "rejects reusing the current password" do
    body = change_password(password, password)

    expect(body.dig("errors", 0, "message")).to match(/different from your current one/)
  end

  it "does nothing when signed out" do
    body = change_password(password, "a-brand-new-password", token: nil)

    expect(body.dig("data", "changePassword")).to be_nil
    expect(user.reload.authenticate(password)).to be_truthy
  end

  it "rejects tokens issued without a password fingerprint" do
    legacy = JWT.encode({ user: user.id, exp: 1.day.from_now.to_i }, AuthToken.secret, "HS256")

    expect(current_email(legacy)).to be_nil
  end

  context "with a real cache" do
    around do |example|
      original = Rails.cache
      Rails.cache = ActiveSupport::Cache::MemoryStore.new
      example.run
    ensure
      Rails.cache = original
    end

    it "throttles repeated wrong current passwords" do
      AuthThrottle::LIMIT.times { change_password("wrong-password", "a-brand-new-password") }

      body = change_password(password, "a-brand-new-password")
      expect(body.dig("errors", 0, "message")).to match(/Too many attempts/)
      expect(user.reload.authenticate(password)).to be_truthy
    end
  end
end
