require 'rails_helper'

RSpec.describe "GraphQL terms of service", type: :request do
  include ActiveJob::TestHelper
  let(:household) { create(:household) }
  let(:user) { create(:user, household:, households: [ household ]) }
  let(:housemate) { create(:user, household:, households: [ household ], **User.terms_accepted_now) }

  def gql(query, variables = {}, as: user)
    headers = as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {}
    post "/graphql", params: { query:, variables: }, headers:, as: :json
    response.parsed_body
  end

  it "asks accounts made before the terms existed to agree" do
    expect(gql("{ currentUser { termsAccepted } }").dig("data", "currentUser", "termsAccepted")).to be(false)
  end

  it "asks again once the terms have a new version" do
    user.update!(terms_accepted_version: "2000-01-01", terms_accepted_at: 1.year.ago)

    expect(gql("{ currentUser { termsAccepted } }").dig("data", "currentUser", "termsAccepted")).to be(false)
  end

  it "records agreeing to the current version" do
    freeze_time do
      body = gql("mutation { acceptTerms { termsAccepted } }")

      expect(body.dig("data", "acceptTerms", "termsAccepted")).to be(true)
      expect(user.reload).to have_attributes(terms_accepted_version: Legal::TERMS_VERSION, terms_accepted_at: Time.current)
    end
  end

  it "doesn't show whether housemates have agreed" do
    housemate
    members = gql("{ households { users { id termsAccepted } } }").dig("data", "households", 0, "users")

    expect(members.find { |m| m["id"] == housemate.id.to_s }["termsAccepted"]).to be_nil
    expect(members.find { |m| m["id"] == user.id.to_s }["termsAccepted"]).to be(false)
  end

  it "needs you to be signed in" do
    expect(gql("mutation { acceptTerms { termsAccepted } }", as: nil)["errors"]).to be_present
  end

  describe "signing up" do
    it "counts as agreeing, once the emailed link makes the account" do
      perform_enqueued_jobs do
        gql('mutation { signup(email: "new@example.com", password: "a long password 123", name: "New") }', as: nil)
      end
      token = ActionMailer::Base.deliveries.last.text_part.body.to_s[%r{/verify-email/(\S+)}, 1]
      gql("mutation($t: String!) { verifyEmail(token: $t) }", { t: token }, as: nil)

      expect(User.find_by!(email: "new@example.com")).to be_terms_accepted
    end

    it "counts as agreeing from an invitation" do
      invitation = Invitation.create!(household:, inviter: housemate, email: "invited@example.com")

      body = gql("mutation($token: String) { signup(email: \"invited@example.com\", password: \"a long password 123\", name: \"Inv\", invitationToken: $token) }",
        { token: invitation.token }, as: nil)

      expect(body["errors"]).to be_nil
      expect(User.find_by!(email: "invited@example.com")).to be_terms_accepted
    end
  end
end
