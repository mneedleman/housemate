require 'rails_helper'

RSpec.describe "GraphQL task rotations", type: :request do
  let(:owner) { create(:user, name: "Ann") }
  let(:household) { create(:household, owner:) }
  let(:housemate) { create(:user, name: "Ben", household:, households: [ household ]) }
  let(:outsider) { create(:user) }
  let!(:item) { create(:timeline_item, user: owner, household:, schedule: { "every" => 1, "unit" => "weeks" }) }

  before { owner.update!(household:, households: [ household ]) }

  def gql(query, variables = {}, as: owner)
    post "/graphql",
      params: { query:, variables: { id: item.id, **variables } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  def rotate(user_ids, start: nil, as: owner)
    gql("mutation($id: ID!, $u: [ID!], $a: ID) { editTimelineItem(id: $id, title: \"Bins\", rotationUserIds: $u, assigneeId: $a) { assignee { id } rotation { id } } }",
      { u: user_ids.map(&:to_s), a: start&.to_s }, as:)
  end

  def result(body) = body.dig("data", "editTimelineItem")

  describe "creating" do
    def create_item(variables)
      gql("mutation($u: [ID!], $a: ID) { createTimelineItem(title: \"Bins\", schedule: { every: 1, unit: weeks }, rotationUserIds: $u, assigneeId: $a) { assignee { id } rotation { id } } }",
        variables)
    end

    it "takes turns, starting with the assignee" do
      body = create_item(u: [ owner.id.to_s, housemate.id.to_s ], a: housemate.id.to_s)

      expect(body["errors"]).to be_nil
      expect(body.dig("data", "createTimelineItem")).to eq(
        "assignee" => { "id" => housemate.id.to_s },
        "rotation" => [ { "id" => owner.id.to_s }, { "id" => housemate.id.to_s } ]
      )
    end

    it "starts with the first without an assignee" do
      body = create_item(u: [ housemate.id.to_s, owner.id.to_s ])

      expect(body.dig("data", "createTimelineItem", "assignee", "id")).to eq(housemate.id.to_s)
    end

    it "refuses a starting person outside the rotation, adding nothing" do
      third = create(:user, household:, households: [ household ])
      body = create_item(u: [ owner.id.to_s, housemate.id.to_s ], a: third.id.to_s)

      expect(body.dig("errors", 0, "message")).to eq("Assignee must be someone in the rotation")
      expect(TimelineItem.count).to eq(1)
    end

    it "refuses a private task that rotates" do
      body = gql("mutation($u: [ID!]) { createTimelineItem(title: \"Bins\", schedule: { every: 1, unit: weeks }, private: true, rotationUserIds: $u) { id } }",
        { u: [ owner.id.to_s, housemate.id.to_s ] })

      expect(body.dig("errors", 0, "message")).to eq("A private task can't rotate")
    end
  end

  it "sets who takes turns, in order, starting with the assignee" do
    body = rotate([ housemate.id, owner.id ], start: owner.id)

    expect(body["errors"]).to be_nil
    expect(result(body)).to eq(
      "assignee" => { "id" => owner.id.to_s },
      "rotation" => [ { "id" => housemate.id.to_s }, { "id" => owner.id.to_s } ]
    )
  end

  it "lets any member of the household set it" do
    expect(rotate([ owner.id, housemate.id ], as: housemate)["errors"]).to be_nil
  end

  it "keeps the rotation when it's omitted" do
    rotate([ owner.id, housemate.id ])

    body = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Renamed\") { rotation { id } } }")

    expect(result(body)["rotation"].size).to eq(2)
  end

  it "changes whose turn it is" do
    rotate([ owner.id, housemate.id ])

    expect(result(rotate([ owner.id, housemate.id ], start: housemate.id)).dig("assignee", "id")).to eq(housemate.id.to_s)
  end

  it "stops rotating with an empty list, and can then assign anyone or no one" do
    rotate([ owner.id, housemate.id ])

    body = gql("mutation($id: ID!) { editTimelineItem(id: $id, title: \"Bins\", rotationUserIds: [], assigneeId: null) { assignee { id } rotation { id } } }")

    expect(result(body)).to eq("assignee" => nil, "rotation" => nil)
  end

  it "refuses someone outside the household" do
    body = rotate([ owner.id, outsider.id ])

    expect(body.dig("errors", 0, "message")).to eq("Everyone in a rotation must be a member of the household")
  end

  it "keeps the task out of reach of other households" do
    expect(rotate([ owner.id, housemate.id ], as: outsider).dig("errors", 0, "message")).to eq("Not found")
  end

  it "passes it on when it's completed" do
    rotate([ owner.id, housemate.id ])

    body = gql("mutation($id: ID!) { completeTimelineItem(id: $id) { assignee { id } } }")

    expect(body.dig("data", "completeTimelineItem", "assignee", "id")).to eq(housemate.id.to_s)
  end

  it "lists the rotation with the timeline" do
    rotate([ owner.id, housemate.id ])

    body = gql("{ timelineItems { id rotation { name } } }")

    expect(body.dig("data", "timelineItems", 0, "rotation")).to eq([ { "name" => "Ann" }, { "name" => "Ben" } ])
  end

  it "doesn't count a rotating task as unassigned when its holder leaves" do
    third = create(:user, household:, households: [ household ])
    rotate([ housemate.id, third.id ])

    post "/graphql",
      params: { query: "mutation($id: ID!) { leaveHousehold(id: $id) }", variables: { id: household.id } },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(housemate)}" }, as: :json

    expect(item.reload.assignee).to eq(third)
    expect(owner.notifications.last.params["unassigned_tasks"]).to eq(0)
  end
end
