require 'rails_helper'

RSpec.describe UserChannel, type: :channel do
  let(:user) { create(:user) }

  before { stub_connection current_user: user }

  it "streams the signed-in user's own messages" do
    subscribe

    expect(subscription).to be_confirmed
    expect(subscription).to have_stream_for(user)
  end
end

RSpec.describe "Household membership broadcasts", type: :request do
  let(:owner) { create(:user) }
  let(:home) { create(:household, name: "Shared Flat", owner: owner) }
  let!(:member) { create(:user, household: home, households: [ home ]) }
  let(:stream) { "household:#{home.id}" }

  before { home.users << owner }

  def gql(query, as:)
    post "/graphql", params: { query: query }, headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" }, as: :json
    response.parsed_body
  end

  it "tells a removed member, and the household, when the owner removes them" do
    remove = -> { gql("mutation { removeUserFromHousehold(id: \"#{home.id}\", userId: \"#{member.id}\") }", as: owner) }

    expect(&remove)
      .to have_broadcasted_to(member).from_channel(UserChannel).with(removedFrom: { id: home.id.to_s, name: "Shared Flat" })
      .and have_broadcasted_to(stream).with(changed: "households")
  end

  it "doesn't tell anyone when the removal is refused" do
    expect { gql("mutation { removeUserFromHousehold(id: \"#{home.id}\", userId: \"#{owner.id}\") }", as: member) }
      .not_to have_broadcasted_to(member).from_channel(UserChannel)
  end

  it "tells the household when someone leaves" do
    expect { gql("mutation { leaveHousehold(id: \"#{home.id}\") }", as: member) }
      .to have_broadcasted_to(stream).with(changed: "households")
  end

  it "tells the household when someone joins from an invitation" do
    invitation = Invitation.create!(household: home, inviter: owner, email: "new@example.com")
    joiner = create(:user, email: "new@example.com")

    expect { invitation.accept!(joiner) }.to have_broadcasted_to(stream).with(changed: "households")
  end
end
