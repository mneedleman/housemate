require 'rails_helper'

RSpec.describe "authed_field", type: :request do
  # Fields anyone can call. Everything else on Query and Mutation must be an authed_field,
  # so a new field is signed-in only unless it's deliberately added here.
  let(:public_fields) do
    {
      "Query" => %w[careSheet currentUser invitation testField],
      "Mutation" => %w[signup login verifyEmail requestPasswordReset resetPassword testField]
    }
  end

  %w[Query Mutation].each do |type_name|
    it "requires sign-in for every non-public #{type_name} field" do
      unguarded = ApiSchema.get_type(type_name).fields.reject do |_name, field|
        field.extensions.any?(Extensions::AuthenticatedExtension)
      end

      expect(unguarded.keys).to match_array(public_fields.fetch(type_name))
    end
  end

  it "returns an UNAUTHENTICATED error when signed out" do
    post "/graphql", params: { query: "{ households { id } }" }, as: :json

    error = response.parsed_body.dig("errors", 0)
    expect(error["message"]).to eq("You need to sign in")
    expect(error.dig("extensions", "code")).to eq("UNAUTHENTICATED")
    expect(response.parsed_body.dig("data", "households")).to be_nil
  end

  it "runs the resolver when signed in" do
    post "/graphql", params: { query: "{ households { id } }" },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(create(:user))}" }, as: :json

    expect(response.parsed_body["errors"]).to be_nil
  end
end
