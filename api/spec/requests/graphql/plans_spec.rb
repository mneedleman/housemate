require "rails_helper"

RSpec.describe "Plans, features and system admins", type: :request do
  let(:household) { create(:household, name: "Home") }
  let!(:user) { create(:user, household:, households: [ household ]) }

  before do
    stub_const("Features::CATALOG", { shopping: {}, kids: { paid: true }, beta_board: { flag: true } })
  end

  def gql(query, variables = {}, as: user)
    post "/graphql", params: { query:, variables: }, headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  describe "currentUser" do
    let(:query) { "{ currentUser { systemAdmin disabledFeatures householdLimit { max used } } }" }

    it "gives the features the free plan leaves off, and its household limit" do
      expect(gql(query).dig("data", "currentUser")).to eq(
        "systemAdmin" => false, "disabledFeatures" => %w[kids beta_board], "householdLimit" => { "max" => 1, "used" => 1 }
      )
    end

    it "turns paid features on and drops the limit with Plus" do
      household.entitlements.create!(product: "plus")
      user.entitlements.create!(product: "plus")
      Flipper.enable_actor(:beta_board, user)

      expect(gql(query).dig("data", "currentUser")).to include(
        "disabledFeatures" => [], "householdLimit" => { "max" => nil, "used" => 0 }
      )
    end

    it "gives the features in another of their households" do
      paid = create(:household).tap { |other| other.entitlements.create!(product: "plus") }
      user.households << paid

      body = gql("query($h: ID) { currentUser { disabledFeatures(householdId: $h) } }", { h: paid.id })
      expect(body.dig("data", "currentUser", "disabledFeatures")).to eq(%w[beta_board])
    end

    it "doesn't give them for a household they're not in" do
      body = gql("query($h: ID) { currentUser { disabledFeatures(householdId: $h) } }", { h: create(:household).id })

      expect(body.dig("errors", 0, "message")).to eq("Not found")
    end

    it "keeps them to yourself" do
      household.users << create(:user, name: "Other")
      body = gql("{ households { users { name systemAdmin disabledFeatures householdLimit { max } } } }")
      other = body.dig("data", "households", 0, "users").find { |member| member["name"] == "Other" }

      expect(other).to eq("name" => "Other", "systemAdmin" => nil, "disabledFeatures" => nil, "householdLimit" => nil)
    end
  end

  it "gives each household's plan" do
    expect(gql("{ households { plan } }").dig("data", "households", 0, "plan")).to eq("free")

    household.entitlements.create!(product: "plus")
    expect(gql("{ households { plan } }").dig("data", "households", 0, "plan")).to eq("plus")
  end

  it "looks up every household's plan in one query" do
    others = create_list(:household, 2).each { |other| user.households << other }
    others.first.entitlements.create!(product: "plus")

    queries = 0
    counter = ->(*, payload) { queries += 1 if payload[:sql].include?(%("entitlements")) }
    plans = ActiveSupport::Notifications.subscribed(counter, "sql.active_record") do
      gql("{ households { id plan } }").dig("data", "households").to_h { |h| [ h["id"].to_i, h["plan"] ] }
    end

    expect(plans).to eq(household.id => "free", others.first.id => "plus", others.last.id => "free")
    expect(queries).to eq(1)
  end

  it "gives the features off in each household, looking them all up in one query" do
    others = create_list(:household, 2).each { |other| user.households << other }
    others.first.entitlements.create!(product: "plus")

    queries = 0
    counter = ->(*, payload) { queries += 1 if payload[:sql].include?(%("entitlements")) }
    disabled = ActiveSupport::Notifications.subscribed(counter, "sql.active_record") do
      gql("{ households { id disabledFeatures } }").dig("data", "households").to_h { |h| [ h["id"].to_i, h["disabledFeatures"] ] }
    end

    expect(disabled).to eq(household.id => %w[kids beta_board], others.first.id => %w[beta_board], others.last.id => %w[kids beta_board])
    expect(queries).to eq(2) # the households' plans, and your own

    user.entitlements.create!(product: "plus")
    expect(gql("{ households { disabledFeatures } }").dig("data", "households").pluck("disabledFeatures").uniq).to eq([ %w[beta_board] ])
  end

  describe "require_feature!" do
    let(:resolver) do
      Types::BaseObject.allocate.tap { |object| object.instance_variable_set(:@context, { current_user: user }) }
    end

    it "refuses a paid feature on the free plan, with code FEATURE_UNAVAILABLE" do
      expect { resolver.require_feature!(:kids, household:) }.to raise_error(Plans::Refused, "That's part of No Butler Plus.") { |error|
        expect(error.code).to eq("FEATURE_UNAVAILABLE")
      }
    end

    it "refuses a feature whose flag is off" do
      expect { resolver.require_feature!(:beta_board, household:) }.to raise_error(Plans::Refused, "That isn't available yet.")
    end

    it "lets through a feature they have" do
      household.entitlements.create!(product: "plus")

      expect { resolver.require_feature!(:kids, household:) }.not_to raise_error
    end

    it "checks the household it's given, not the current one" do
      household.entitlements.create!(product: "plus")
      free = create(:household).tap { |other| user.households << other }

      expect { resolver.require_feature!(:kids, household: free) }.to raise_error(Plans::Refused)
    end
  end

  describe "the feature flags dashboard" do
    let(:password) { "the-admins-password" }
    let(:admin) { create(:user, system_admin: true, password:) }

    def flags_url(as:, password: self.password)
      gql("mutation($password: String!) { adminFlagsUrl(password: $password) }", { password: }, as:)
    end

    it "won't give the link to anyone but a system admin" do
      body = flags_url(as: user)

      expect(body.dig("errors", 0, "extensions", "code")).to eq("FORBIDDEN")
    end

    it "won't give the link without their password, so a stolen session can't reach it" do
      body = flags_url(as: admin, password: "not-it")

      expect(body.dig("errors", 0, "message")).to eq("Your password is incorrect")
      expect(body.dig("data")).to be_nil
    end

    describe "with wrong passwords counted" do
      around do |example|
        original = Rails.cache
        Rails.cache = ActiveSupport::Cache::MemoryStore.new
        example.run
      ensure
        Rails.cache = original
      end

      it "stops trying after too many wrong passwords" do
        AuthThrottle::LIMIT.times { flags_url(as: admin, password: "not-it") }

        expect(flags_url(as: admin).dig("errors", 0, "message")).to match(/Too many attempts/)
      end
    end

    it "shows the names of people a flag is on for as text, not markup" do
      Flipper.enable_actor(:beta_board, create(:user, name: %(<a href="https://evil.example">Sign in again</a>)))
      get flags_url(as: admin).dig("data", "adminFlagsUrl")
      get "/admin/flags/features/beta_board"

      expect(response.body).not_to include(%(<a href="https://evil.example"))
      expect(response.body).to include(%(&lt;a href="https://evil.example"&gt;Sign in again&lt;/a&gt;))
    end

    it "signs a system admin in from the link, for /admin alone" do
      get flags_url(as: admin).dig("data", "adminFlagsUrl")

      expect(response).to redirect_to("/admin/flags")
      expect(response.headers["set-cookie"]).to match(%r{_nobutler_admin=.*path=/admin;.*httponly}i)
      get "/admin/flags"
      expect(response).to redirect_to("/admin/flags/features")
      follow_redirect!
      expect(response).to have_http_status(:ok)
      expect(response.body).to include("beta_board")
    end

    it "refuses the dashboard without signing in" do
      get "/admin/flags"

      expect(response).to have_http_status(:forbidden)
    end

    it "lets a link be used only once" do
      url = flags_url(as: admin).dig("data", "adminFlagsUrl")
      get url
      expect(response).to redirect_to("/admin/flags")
      expect(admin.reload.admin_signed_in_at).to be_present

      reset!
      get url
      expect(response).to have_http_status(:forbidden)
    end

    it "refuses a link that's expired, or tampered with" do
      url = flags_url(as: admin).dig("data", "adminFlagsUrl")
      travel_to(2.minutes.from_now) { get url }
      expect(response).to have_http_status(:forbidden)

      get "#{url}x"
      expect(response).to have_http_status(:forbidden)
    end

    it "stops letting them in once they're no longer a system admin, or have signed out everywhere" do
      get flags_url(as: admin).dig("data", "adminFlagsUrl")
      admin.update!(system_admin: false)
      get "/admin/flags"
      expect(response).to have_http_status(:forbidden)

      admin.update!(system_admin: true)
      get flags_url(as: admin).dig("data", "adminFlagsUrl")
      admin.increment!(:auth_version)
      get "/admin/flags"
      expect(response).to have_http_status(:forbidden)
    end

    describe "signing out" do
      it "ends the session, even for a copy of the cookie" do
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        copy = cookies["_nobutler_admin"]

        get "/admin/sign_out"
        expect(response).to redirect_to(Rails.configuration.x.app_url)

        cookies["_nobutler_admin"] = copy
        get "/admin/flags"
        expect(response).to have_http_status(:forbidden)
      end

      it "ends the session when the app logs out (POST), with no redirect" do
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        copy = cookies["_nobutler_admin"]

        post "/admin/sign_out"
        expect(response).to have_http_status(:no_content)

        cookies["_nobutler_admin"] = copy
        get "/admin/flags"
        expect(response).to have_http_status(:forbidden)
      end

      it "keeps one session at a time: signing in again ends the last one" do
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        old = cookies["_nobutler_admin"]
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        get "/admin/flags/features"
        expect(response).to have_http_status(:ok)

        cookies["_nobutler_admin"] = old
        get "/admin/flags/features"
        expect(response).to have_http_status(:forbidden)
      end

      it "doesn't let an old copy of the cookie end a newer session" do
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        old = cookies["_nobutler_admin"]
        get flags_url(as: admin).dig("data", "adminFlagsUrl")
        current = cookies["_nobutler_admin"]

        cookies["_nobutler_admin"] = old
        post "/admin/sign_out"

        cookies["_nobutler_admin"] = current
        get "/admin/flags/features"
        expect(response).to have_http_status(:ok)
      end
    end

    it "lets a system admin turn a flag on" do
      get flags_url(as: admin).dig("data", "adminFlagsUrl")
      get "/admin/flags/features/beta_board"
      token = response.body[/name="authenticity_token" value="([^"]+)"/, 1]

      post "/admin/flags/features/beta_board/boolean", params: { action: "Enable", authenticity_token: token }

      expect(Flipper.enabled?(:beta_board)).to be(true)
    end

    it "refuses a change without the dashboard's own form token" do
      get flags_url(as: admin).dig("data", "adminFlagsUrl")

      post "/admin/flags/features/beta_board/boolean", params: { action: "Enable" }

      expect(response).to have_http_status(:forbidden)
      expect(Flipper.enabled?(:beta_board)).to be(false)
    end
  end
end
