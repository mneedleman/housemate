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

      expect(body.dig("errors", 0, "message")).to eq("Assignees must be members of the household")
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

      expect(body.dig("errors", 0, "message")).to eq("Assignees must be members of the household")
      expect(item.reload.assignee).to eq(housemate)
    end
  end

  it "lists the assignee with each item" do
    create(:timeline_item, user: owner, household: household, assignee: housemate)

    body = gql("{ timelineItems { assignee { id name } } }")

    expect(body.dig("data", "timelineItems", 0, "assignee", "id")).to eq(housemate.id.to_s)
  end

  describe "several people" do
    let(:third) { create(:user, household: household, households: [ household ]) }
    let(:ids_of) { ->(body, field) { body.dig("data", field, "assignees").map { |user| user["id"] } } }

    it "assigns them, in the order given" do
      body = gql("mutation($a: [ID!]) { createTimelineItem(title: \"Bins\", assigneeIds: $a) { assignees { id } assignee { id } } }",
        { a: [ third.id, housemate.id ] })

      expect(body["errors"]).to be_nil
      expect(ids_of.(body, "createTimelineItem")).to eq([ third.id.to_s, housemate.id.to_s ])
      # Older apps see the first of them
      expect(body.dig("data", "createTimelineItem", "assignee", "id")).to eq(third.id.to_s)
    end

    it "refuses anyone outside the household" do
      body = gql("mutation($a: [ID!]) { createTimelineItem(title: \"Bins\", assigneeIds: $a) { id } }",
        { a: [ housemate.id, outsider.id ] })

      expect(body.dig("errors", 0, "message")).to eq("Assignees must be members of the household")
    end

    it "refuses them with a rotation: taking turns, it's one person at a time" do
      body = gql("mutation($a: [ID!], $r: [ID!]) { createTimelineItem(title: \"Bins\", assigneeIds: $a, rotationUserIds: $r) { id } }",
        { a: [ owner.id, housemate.id ], r: [ owner.id, housemate.id ] })

      expect(body.dig("errors", 0, "message")).to include("one person at a time")
      expect(TimelineItem.count).to eq(0)
    end

    it "refuses them for a task that takes turns, until it stops" do
      item = create(:timeline_item, user: owner, household: household).rotate_between!([ owner.id, housemate.id ])
      edit = ->(args) do
        gql("mutation($id: ID!, $a: [ID!]) { editTimelineItem(id: $id, title: \"Bins\", assigneeIds: $a#{args}) { assignees { id } rotation { id } } }",
          { id: item.id, a: [ owner.id, housemate.id ] })
      end

      expect(edit.("").dig("errors", 0, "message")).to include("more than one person while it takes turns")
      stopped = edit.(", rotationUserIds: []")
      expect(stopped["errors"]).to be_nil
      expect(ids_of.(stopped, "editTimelineItem")).to eq([ owner.id.to_s, housemate.id.to_s ])
      expect(stopped.dig("data", "editTimelineItem", "rotation")).to be_nil
    end

    it "replaces them, keeps them when left out, and clears them with an empty list" do
      item = create(:timeline_item, user: owner, household: household, assignee_ids: [ owner.id, housemate.id ])
      edit = ->(args, vars = {}) do
        gql("mutation($id: ID!#{', $a: [ID!]' if args.present?}) { editTimelineItem(id: $id, title: \"Bins\"#{args}) { assignees { id } } }",
          { id: item.id, **vars })
      end

      expect(ids_of.(edit.(""), "editTimelineItem")).to eq([ owner.id.to_s, housemate.id.to_s ])
      expect(ids_of.(edit.(", assigneeIds: $a", a: [ third.id ]), "editTimelineItem")).to eq([ third.id.to_s ])
      expect(ids_of.(edit.(", assigneeIds: $a", a: []), "editTimelineItem")).to eq([])
    end

    it "refuses assigneeIds and assigneeId together" do
      body = gql("mutation($a: [ID!], $b: ID) { createTimelineItem(title: \"Bins\", assigneeIds: $a, assigneeId: $b) { id } }",
        { a: [ housemate.id ], b: owner.id })

      expect(body.dig("errors", 0, "message")).to eq("Give assigneeIds or assigneeId, not both")
    end

    describe "when one of them is no longer around" do
      let!(:item) { create(:timeline_item, user: owner, household: household, assignee_ids: [ housemate.id, third.id ]) }

      it "leaves the others on it when they leave" do
        gql("mutation($id: ID!) { leaveHousehold(id: $id) }", { id: household.id }, as: housemate)

        expect(item.reload.assignee_ids).to eq([ third.id ])
        # Still someone's, so it isn't counted as unassigned
        expect(Notification.last.params["unassigned_tasks"]).to eq(0)
      end

      it "puts the owner in their place when the owner chooses that" do
        gql("mutation($id: ID!, $u: ID!) { removeUserFromHousehold(id: $id, userId: $u, assignedTasks: assign_to_owner) }",
          { id: household.id, u: housemate.id })

        expect(item.reload.assignee_ids).to eq([ owner.id, third.id ])
      end

      it "leaves the others on it when they delete their account" do
        housemate.destroy_account!

        expect(item.reload.assignee_ids).to eq([ third.id ])
      end

      it "takes them off when it's restored from the recovery bin after they've left" do
        item.destroy!
        household.users.delete(housemate)

        item.restore_from_bin!

        expect(item.reload.assignee_ids).to eq([ third.id ])
      end
    end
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
