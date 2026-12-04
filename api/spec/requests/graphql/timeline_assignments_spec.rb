require 'rails_helper'

RSpec.describe "GraphQL task assignments", type: :request do
  let(:owner) { create(:user) }
  let(:household) { create(:household, owner: owner) }
  let(:housemate) { create(:user, household: household, households: [ household ]) }
  let(:outsider) { create(:user) }

  before { owner.update!(household: household, households: [ household ]) }

  def gql(query, variables = {}, as: owner)
    post "/graphql",
      params: { query: query, variables: variables },
      headers: { "Authorization" => "Bearer #{AuthToken.encode(as)}" },
      as: :json
    response.parsed_body
  end

  describe "creating" do
    let(:create_query) do
      "mutation($a: ID) { createTimelineItem(title: \"Bins\", assigneeId: $a) { assignee { id } } }"
    end

    it "assigns a housemate" do
      body = gql(create_query, { a: housemate.id })

      expect(body["errors"]).to be_nil
      expect(body.dig("data", "createTimelineItem", "assignee", "id")).to eq(housemate.id.to_s)
    end

    it "is optional" do
      body = gql("mutation { createTimelineItem(title: \"Bins\") { assignee { id } } }")

      expect(body["errors"]).to be_nil
      expect(body.dig("data", "createTimelineItem", "assignee")).to be_nil
    end

    it "refuses someone outside the household" do
      body = gql(create_query, { a: outsider.id })

      expect(body.dig("errors", 0, "message")).to eq("Assignee must be a member of the household")
      expect(TimelineItem.count).to eq(0)
    end
  end

  describe "editing" do
    let!(:item) { create(:timeline_item, user: owner, household: household, assignee: housemate) }

    def edit(args, variables = {})
      gql("mutation($id: ID!, $a: ID) { editTimelineItem(id: $id, title: \"Bins\"#{args}) { assignee { id } } }",
        { id: item.id, **variables })
    end

    it "keeps the assignee when it's omitted" do
      edit("")

      expect(item.reload.assignee).to eq(housemate)
    end

    it "unassigns with null" do
      edit(", assigneeId: $a", a: nil)

      expect(item.reload.assignee).to be_nil
    end

    it "reassigns to another member" do
      edit(", assigneeId: $a", a: owner.id)

      expect(item.reload.assignee).to eq(owner)
    end

    it "refuses someone outside the household" do
      body = edit(", assigneeId: $a", a: outsider.id)

      expect(body.dig("errors", 0, "message")).to eq("Assignee must be a member of the household")
      expect(item.reload.assignee).to eq(housemate)
    end
  end

  it "lists the assignee with each item" do
    create(:timeline_item, user: owner, household: household, assignee: housemate)

    body = gql("{ timelineItems { assignee { id name } } }")

    expect(body.dig("data", "timelineItems", 0, "assignee", "id")).to eq(housemate.id.to_s)
  end

  describe "when the assignee is no longer around" do
    let(:other) { create(:household, owner: housemate, users: [ housemate ]) }
    let!(:item) { create(:timeline_item, user: owner, household: household, assignee: housemate) }
    let!(:elsewhere) { create(:timeline_item, user: housemate, household: other, assignee: housemate) }

    it "unassigns their tasks in a household they leave, and only there" do
      gql("mutation($id: ID!) { leaveHousehold(id: $id) }", { id: household.id }, as: housemate)

      expect(item.reload.assignee).to be_nil
      expect(elsewhere.reload.assignee).to eq(housemate)
    end

    it "unassigns their tasks when the owner removes them" do
      gql("mutation($id: ID!, $u: ID!) { removeUserFromHousehold(id: $id, userId: $u) }",
        { id: household.id, u: housemate.id })

      expect(item.reload.assignee).to be_nil
    end

    it "gives their tasks to the owner when the owner chooses that" do
      body = gql("mutation($id: ID!, $u: ID!) { removeUserFromHousehold(id: $id, userId: $u, assignedTasks: assign_to_owner) }",
        { id: household.id, u: housemate.id })

      expect(body["errors"]).to be_nil
      expect(item.reload.assignee).to eq(owner)
      expect(elsewhere.reload.assignee).to eq(housemate)
    end

    it "keeps their tasks, unassigned, when they delete their account" do
      housemate.destroy_account!

      expect(item.reload.assignee).to be_nil
    end
  end
end
