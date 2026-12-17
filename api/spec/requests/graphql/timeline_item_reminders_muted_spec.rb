require 'rails_helper'

RSpec.describe "GraphQL setTimelineItemRemindersMuted", type: :request do
  let!(:user) { create(:user) }
  let!(:housemate) { create(:user) }
  let!(:home) { create(:household, owner: user).tap { |h| h.users << user << housemate; user.update!(household: h) } }
  let!(:item) { create(:timeline_item, household: home, user:, schedule: { "every" => 1, "unit" => "months" }) }

  def gql(query, variables = {}, token: AuthToken.encode(user))
    headers = token ? { "Authorization" => "Bearer #{token}" } : {}
    post "/graphql", params: { query: query, variables: variables }, headers: headers, as: :json
    response.parsed_body
  end

  let(:mutation) do
    "mutation($id: ID!, $muted: Boolean!) { setTimelineItemRemindersMuted(id: $id, muted: $muted) { id remindersMuted } }"
  end

  it "is off by default and shows on tasks" do
    create(:timeline_item, household: home, user:)
    items = gql("{ timelineItems { remindersMuted } }").dig("data", "timelineItems")
    expect(items.pluck("remindersMuted")).to eq([ false, false ])
  end

  it "mutes and unmutes one task for the current user only" do
    other = create(:timeline_item, household: home, user:)

    result = gql(mutation, { id: item.id, muted: true }).dig("data", "setTimelineItemRemindersMuted")
    expect(result).to eq("id" => item.id.to_s, "remindersMuted" => true)
    expect(user.reminders_muted_for?(item)).to be(true)
    expect(user.reminders_muted_for?(other)).to be(false)
    expect(housemate.reminders_muted_for?(item)).to be(false)

    items = gql("{ timelineItems { id remindersMuted } }").dig("data", "timelineItems")
    expect(items.to_h { |i| [ i["id"], i["remindersMuted"] ] }).to eq(item.id.to_s => true, other.id.to_s => false)

    # Muting twice is fine
    gql(mutation, { id: item.id, muted: true })
    expect(gql(mutation, { id: item.id, muted: false }).dig("data", "setTimelineItemRemindersMuted", "remindersMuted")).to be(false)
    expect(TaskReminderMute.count).to eq(0)
  end

  it "doesn't touch tasks they can't see" do
    elsewhere = create(:timeline_item, household: create(:household).tap { |h| h.users << create(:user) })
    hidden = create(:timeline_item, household: home, user: housemate, private: true)

    expect(gql(mutation, { id: elsewhere.id, muted: true })["errors"]).to be_present
    expect(gql(mutation, { id: hidden.id, muted: true })["errors"]).to be_present
    expect(TaskReminderMute.count).to eq(0)
  end

  it "goes with the task when it's deleted for good" do
    user.mute_reminders_for!(item)
    item.really_destroy!
    expect(TaskReminderMute.count).to eq(0)
  end

  it "does nothing when signed out" do
    expect(gql(mutation, { id: item.id, muted: true }, token: nil).dig("data", "setTimelineItemRemindersMuted")).to be_nil
    expect(TaskReminderMute.count).to eq(0)
  end
end
