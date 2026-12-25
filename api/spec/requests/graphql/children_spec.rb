require 'rails_helper'

RSpec.describe "GraphQL kids", type: :request do
  let(:home) { create(:household, name: "Home") }
  let(:parent) { create(:user, name: "Pat Parent", household: home, households: [ home ], time_zone: "America/New_York") }
  let(:housemate) { create(:user, name: "Hal Housemate", household: home, households: [ home ]) }
  let(:outsider) { create(:household).then { |household| create(:user, household:, households: [ household ]) } }

  # Points, two homes and babysitting links are paid for (Features::CATALOG): on Plus unless a test
  # says otherwise
  let(:on_plus) { true }

  before do
    home.update!(owner: parent)
    # Started well before, as some tests travel back in time
    home.entitlements.create!(product: "plus", starts_at: 1.year.ago) if on_plus
  end

  def gql(query, as: parent, **variables)
    headers = as ? { "Authorization" => "Bearer #{AuthToken.encode(as)}" } : {}
    post "/graphql", params: { query:, variables: }, headers:, as: :json
    response.parsed_body
  end

  def add_child(name = "Sam", as: parent, **args)
    body = gql(<<~GQL, as:, name:, **args)
      mutation($name: String!, $birthday: ISO8601Date, $needsApproval: Boolean, $guardianIds: [ID!]) {
        addChild(name: $name, birthday: $birthday, needsApproval: $needsApproval, guardianIds: $guardianIds) { id name }
      }
    GQL
    User.find(body.dig("data", "addChild", "id"))
  end

  def task_for(kid, **attrs)
    create(:timeline_item, household: home, user: parent, title: "Make your bed", assignee_ids: [ kid.id ],
      schedule: { "every" => 1, "unit" => "days" }, next_due_at: 1.hour.from_now, **attrs)
  end

  describe "adding a kid" do
    it "adds a profile without an account to the household, with the adder as a parent" do
      kid = add_child("Sam", birthday: "2018-03-02", guardianIds: [ housemate.id ])

      expect(kid).to have_attributes(child?: true, email: nil, password_digest: nil)
      expect(home.users).to include(kid)
      expect(kid.guardians).to contain_exactly(parent, housemate)
      expect(kid.child_profile.birthday).to eq(Date.new(2018, 3, 2))
    end

    it "lists them among the members, as a kid with no email" do
      add_child("Sam")
      users = gql("{ households { users { name email isChild } } }").dig("data", "households", 0, "users")
      expect(users).to include("name" => "Sam", "email" => "", "isChild" => true)
    end

    it "can't sign in" do
      add_child("Sam")
      body = gql('mutation { login(email: "", password: "") }', as: nil)
      expect(body.dig("data", "login")).to be_nil
    end

    it "needs a name" do
      expect(gql('mutation { addChild(name: " ") { id } }').dig("errors", 0, "message")).to match(/Name can't be blank/)
    end
  end

  describe "a kid's profile" do
    let!(:kid) { add_child("Sam Smith", birthday: 8.years.ago.to_date.iso8601) }

    it "is changed by their parents, a list at a time" do
      body = gql(<<~GQL, id: kid.id)
        mutation($id: ID!) {
          editChild(id: $id, allergies: "Peanuts", school: [{ item: "Pickup", details: "3:15, side gate" }], notes: ["No screens after 7"]) {
            allergies age school { item details } notes
          }
        }
      GQL
      expect(body.dig("data", "editChild")).to eq(
        "allergies" => "Peanuts", "age" => 8, "school" => [ { "item" => "Pickup", "details" => "3:15, side gate" } ],
        "notes" => [ "No screens after 7" ]
      )
    end

    it "can't be changed by a grown-up who isn't their parent" do
      body = gql('mutation($id: ID!) { editChild(id: $id, allergies: "None") { id } }', as: housemate, id: kid.id)
      expect(body.dig("errors", 0, "message")).to eq("Only Sam Smith's parents can do that")
    end

    it "is seen by anyone in their household, but nobody else" do
      expect(gql("query($id: ID!) { child(id: $id) { name isMine } }", as: housemate, id: kid.id).dig("data", "child"))
        .to eq("name" => "Sam Smith", "isMine" => false)
      expect(gql("query($id: ID!) { child(id: $id) { name } }", as: outsider, id: kid.id).dig("errors", 0, "message"))
        .to eq("Not found")
    end

    it "can gain and lose parents, keeping at least one" do
      gql("mutation($id: ID!, $u: ID!) { setChildGuardian(id: $id, userId: $u, guardian: true) { id } }", id: kid.id, u: housemate.id)
      expect(kid.guardians).to contain_exactly(parent, housemate)

      gql("mutation($id: ID!, $u: ID!) { setChildGuardian(id: $id, userId: $u, guardian: false) { id } }", id: kid.id, u: parent.id)
      body = gql("mutation($id: ID!, $u: ID!) { setChildGuardian(id: $id, userId: $u, guardian: false) { id } }",
        as: housemate, id: kid.id, u: housemate.id)
      expect(body.dig("errors", 0, "message")).to eq("Sam Smith needs at least one parent")
    end
  end

  describe "tasks a kid ticks off" do
    let!(:kid) { add_child("Sam") }
    let!(:item) { task_for(kid, points: 5) }

    def submit(as: parent)
      gql(<<~GQL, as:, id: item.id, kid: kid.id, due: item.next_due_at.iso8601)
        mutation($id: ID!, $kid: ID!, $due: ISO8601DateTime) {
          submitTaskForChild(id: $id, childId: $kid, nextDueAt: $due) { lastCompletedAt submission { id status child { name } } }
        }
      GQL
    end

    def review(approve:, note: nil, as: housemate)
      id = item.task_submissions.pending.last.id
      gql(<<~GQL, as:, id:, approve:, note:)
        mutation($id: ID!, $approve: Boolean!, $note: String) {
          reviewTaskSubmission(id: $id, approve: $approve, note: $note) { lastCompletedAt submission { status note } }
        }
      GQL
    end

    it "waits for a grown-up to check, telling the kid's parents" do
      body = submit
      expect(body.dig("data", "submitTaskForChild")).to match(
        "lastCompletedAt" => nil, "submission" => { "id" => kind_of(String), "status" => "pending", "child" => { "name" => "Sam" } }
      )
      expect(item.reload.last_completed_at).to be_nil
      expect(parent.notifications.last.message).to eq("Sam says “Make your bed” in Home is done. Check it?")
      expect(housemate.notifications).to be_empty
    end

    it "is only sent once while it's waiting" do
      submit
      submit
      expect(item.task_submissions.count).to eq(1)
    end

    it "is listed for the household to check" do
      submit
      list = gql("{ taskSubmissions { child { name } task { title } } }", as: housemate).dig("data", "taskSubmissions")
      expect(list).to eq([ { "child" => { "name" => "Sam" }, "task" => { "title" => "Make your bed" } } ])
      expect(gql("{ households { pendingSubmissionCount } }").dig("data", "households", 0, "pendingSubmissionCount")).to eq(1)
    end

    it "approved, is marked done by the kid and earns its points" do
      submit
      body = review(approve: true)

      expect(body.dig("data", "reviewTaskSubmission", "lastCompletedAt")).to be_present
      expect(item.timeline_item_instances.last).to have_attributes(user: kid, points: 5)
      allowance = gql("query($id: ID!) { child(id: $id) { allowance { earned balance earnedThisWeek } } }", id: kid.id)
      expect(allowance.dig("data", "child", "allowance")).to eq("earned" => 5, "balance" => 5, "earnedThisWeek" => 5)
    end

    it "sent back, stays to do with a note for the kid" do
      submit
      body = review(approve: false, note: "The blanket's on the floor")

      expect(body.dig("data", "reviewTaskSubmission")).to eq(
        "lastCompletedAt" => nil, "submission" => { "status" => "returned", "note" => "The blanket's on the floor" }
      )
    end

    it "can be taken back while it's waiting" do
      submit
      gql("mutation($id: ID!) { withdrawTaskSubmission(id: $id) { id } }", id: item.id)
      expect(item.task_submissions.last.status).to eq("withdrawn")
    end

    it "is approved when a grown-up marks the task done, so the kid gets the credit and the points" do
      submit
      gql("mutation($id: ID!) { completeTimelineItem(id: $id) { id } }", as: housemate, id: item.id)
      expect(item.task_submissions.last).to have_attributes(status: "approved", reviewed_by: housemate)
      expect(item.timeline_item_instances.last).to have_attributes(user: kid, points: 5)
      expect(Allowance.new(child: kid, household: home).balance).to eq(5)
    end

    it "is withdrawn when the task is done some other way, by whoever did it" do
      submit
      item.complete!(by: housemate)
      expect(item.task_submissions.last.status).to eq("withdrawn")
      expect(item.timeline_item_instances.last.user).to eq(housemate)
    end

    it "can't be approved once the task has moved on" do
      submit
      item.task_submissions.pending.last.tap do |submission|
        item.update!(next_due_at: 3.days.from_now)
        body = gql('mutation($id: ID!) { reviewTaskSubmission(id: $id, approve: true) { id } }', id: submission.id)
        expect(body.dig("errors", 0, "message")).to match(/has changed since/)
        expect(submission.reload.status).to eq("withdrawn")
      end
    end

    it "is done straight away for a kid whose tasks don't need checking" do
      kid.child_profile.update!(needs_approval: false)
      expect(submit.dig("data", "submitTaskForChild", "lastCompletedAt")).to be_present
      expect(item.timeline_item_instances.last.user).to eq(kid)
    end

    it "refuses a task that isn't theirs" do
      other = create(:timeline_item, household: home, user: parent)
      body = gql("mutation($id: ID!, $kid: ID!) { submitTaskForChild(id: $id, childId: $kid) { id } }", id: other.id, kid: kid.id)
      expect(body.dig("errors", 0, "message")).to eq("That isn't one of Sam's tasks")
    end

    it "lists what they have to do" do
      task_for(kid, title: "Later", next_due_at: 3.days.from_now)
      titles = gql("query($id: ID!) { childTasks(id: $id) { title } }", id: kid.id).dig("data", "childTasks").map { |t| t["title"] }
      expect(titles).to eq([ "Make your bed", "Later" ])
    end

    it "can take turns with grown-ups" do
      body = gql(<<~GQL, id: item.id, ids: [ kid.id, housemate.id ])
        mutation($id: ID!, $ids: [ID!]) { editTimelineItem(id: $id, title: "Dishes", rotationUserIds: $ids) { rotation { name } } }
      GQL
      expect(body.dig("data", "editTimelineItem", "rotation")).to eq([ { "name" => "Sam" }, { "name" => "Hal Housemate" } ])
    end
  end

  describe "checklists" do
    it "are ticked off a step at a time, and cleared when it's done" do
      body = gql(<<~GQL)
        mutation { createTimelineItem(title: "Morning routine", checklist: [" Get dressed ", "", "Brush teeth"], points: 2) { id checklist points } }
      GQL
      created = body.dig("data", "createTimelineItem")
      expect(created).to include("checklist" => [ "Get dressed", "Brush teeth" ], "points" => 2)

      ticked = gql('mutation($id: ID!) { tickChecklistStep(id: $id, index: 1) { checklistDone } }', id: created["id"])
      expect(ticked.dig("data", "tickChecklistStep", "checklistDone")).to eq([ 1 ])
      expect(gql('mutation($id: ID!) { tickChecklistStep(id: $id, index: 5) { id } }', id: created["id"]).dig("errors", 0, "message"))
        .to eq("There's no step 6")

      done = gql('mutation($id: ID!) { completeTimelineItem(id: $id) { checklistDone } }', id: created["id"])
      expect(done.dig("data", "completeTimelineItem", "checklistDone")).to eq([])
    end

    it "come with the kids' routine templates" do
      body = gql('mutation { addTaskTemplates(templateIds: ["morning_routine"]) { checklist } }')
      expect(body.dig("data", "addTaskTemplates", 0, "checklist")).to include("Brush your teeth")
    end
  end

  describe "allowance" do
    let!(:kid) { add_child("Sam") }

    before do
      item = task_for(kid, points: 10)
      item.complete!(by: kid)
    end

    it "pays out points as money at the household's point value" do
      gql('mutation($h: ID!) { setPointValue(householdId: $h, cents: 25) { pointValueCents } }', h: home.id)
      body = gql(<<~GQL, id: kid.id, h: home.id)
        mutation($id: ID!, $h: ID!) {
          payAllowance(id: $id, householdId: $h, points: 4, note: "Ice cream") {
            allowance { balance balanceCents payouts { points amountCents note paidBy { name } } }
          }
        }
      GQL
      expect(body.dig("data", "payAllowance", "allowance")).to eq(
        "balance" => 6, "balanceCents" => 150,
        "payouts" => [ { "points" => 4, "amountCents" => 100, "note" => "Ice cream", "paidBy" => { "name" => "Pat Parent" } } ]
      )
    end

    it "can't pay out more than they have" do
      body = gql('mutation($id: ID!, $h: ID!) { payAllowance(id: $id, householdId: $h, points: 11) { id } }', id: kid.id, h: home.id)
      expect(body.dig("errors", 0, "message")).to eq("That's more than Sam's balance of 10")
    end

    context "on the free plan" do
      let(:on_plus) { false }
      let(:pointed) { home.timeline_items.find_by!(points: 10) }

      def code(body) = body.dig("errors", 0, "extensions", "code")

      it "refuses giving a task points, paying out and setting a point's value" do
        expect(code(gql('mutation { createTimelineItem(title: "Dishes", points: 5) { id } }'))).to eq("FEATURE_UNAVAILABLE")
        expect(code(gql('mutation($id: ID!) { editTimelineItem(id: $id, title: "Bed", points: 20) { id } }', id: pointed.id)))
          .to eq("FEATURE_UNAVAILABLE")
        expect(code(gql('mutation($id: ID!, $h: ID!) { payAllowance(id: $id, householdId: $h) { id } }', id: kid.id, h: home.id)))
          .to eq("FEATURE_UNAVAILABLE")
        expect(code(gql('mutation($h: ID!) { setPointValue(householdId: $h, cents: 25) { id } }', h: home.id)))
          .to eq("FEATURE_UNAVAILABLE")
        expect(AllowancePayout.count).to eq(0)
      end

      it "still adds tasks without points, and edits ones that have them, keeping or taking them off" do
        expect(gql('mutation { createTimelineItem(title: "Dishes") { id } }').dig("data", "createTimelineItem")).to be_present
        expect(gql('mutation($id: ID!) { editTimelineItem(id: $id, title: "Bed", points: 10) { points } }', id: pointed.id)
          .dig("data", "editTimelineItem", "points")).to eq(10)
        expect(gql('mutation($id: ID!) { editTimelineItem(id: $id, title: "Bed", points: null) { points } }', id: pointed.id)
          .dig("data", "editTimelineItem", "points")).to be_nil
      end

      it "still shows what they've earned" do
        body = gql("query($id: ID!) { child(id: $id) { allowance { balance } } }", id: kid.id)
        expect(body.dig("data", "child", "allowance", "balance")).to eq(10)
      end
    end
  end

  describe "a kid in two households" do
    let!(:kid) { add_child("Sam") }
    let(:other_home) { create(:household, name: "Dad's") }
    let(:other_parent) { create(:user, name: "Dee", household: other_home, households: [ other_home ]) }

    before { other_home.entitlements.create!(product: "plus", starts_at: 1.year.ago) }

    def code = gql("mutation($id: ID!) { createChildLink(id: $id) { code } }", id: kid.id).dig("data", "createChildLink", "code")

    it "is added to the other household with a code, making its user a parent too" do
      body = gql("mutation($code: String!) { useChildLink(code: $code) { name } }", as: other_parent, code: code.downcase)

      expect(body.dig("data", "useChildLink", "name")).to eq("Sam")
      expect(kid.households).to contain_exactly(home, other_home)
      expect(kid.guardians).to contain_exactly(parent, other_parent)
      expect(parent.notifications.last.message).to eq(
        "Dee added Sam to Dad's, and is now one of their parents. If that's not right, remove them as a parent on Sam's page."
      )
      expect(other_parent.notifications).to be_empty
    end

    it "only takes a code once, and not after it expires" do
      outsider.household.entitlements.create!(product: "plus")
      used = code
      gql("mutation($code: String!) { useChildLink(code: $code) { name } }", as: other_parent, code: used)
      expect(gql("mutation($code: String!) { useChildLink(code: $code) { name } }", as: outsider, code: used).dig("errors", 0, "message"))
        .to eq("That code has already been used. Ask for a new one.")

      stale = code
      travel 4.days
      expect(gql("mutation($code: String!) { useChildLink(code: $code) { name } }", as: outsider, code: stale).dig("errors", 0, "message"))
        .to eq("That code has expired. Ask for a new one.")
    end

    it "keeps their tasks clear of the weeks they're away" do
      travel_to Time.zone.local(2026, 12, 14, 12) # a Monday
      set = gql(<<~GQL, id: kid.id, h: home.id)
        mutation($id: ID!, $h: ID!) {
          setChildCustody(id: $id, householdId: $h, custody: { pattern: alternate_weeks, startsOn: "2026-12-14" }) {
            custody { label } hereToday
          }
        }
      GQL
      expect(set.dig("data", "setChildCustody")).to eq("custody" => { "label" => "Every other week, starting Mons (from Dec 14)" }, "hereToday" => true)

      # Due the next Monday, the first day of their week away: moved to the Monday after
      item = create(:timeline_item, household: home, user: parent, assignee_ids: [ kid.id ], time_zone: "UTC",
        schedule: { "every" => 1, "unit" => "weeks" }, next_due_at: Time.zone.local(2026, 12, 21, 12))
      expect(item.next_due_at.to_date).to eq(Date.new(2026, 12, 28))
    end

    it "passes their turn on while they're away" do
      travel_to Time.zone.local(2026, 12, 14, 12)
      item = create(:timeline_item, household: home, user: parent, title: "Foo", schedule: { "every" => 1, "unit" => "days" }, time_zone: "UTC",
        next_due_at: Time.zone.local(2026, 12, 21, 12))
      item.rotate_between!([ kid.id, housemate.id ])
      gql(<<~GQL, id: kid.id, h: home.id)
        mutation($id: ID!, $h: ID!) { setChildCustody(id: $id, householdId: $h, custody: { pattern: weekdays, weekdays: [5, 6] }) { id } }
      GQL
      expect(item.reload.assignees).to eq([ housemate ])
      expect(housemate.notifications.last.message).to eq("“Foo” in Home is your turn next.")
    end

    it "is refused where it'd be added if that household isn't on Plus, wherever the code was made" do
      other_home.entitlements.destroy_all
      body = gql("mutation($code: String!) { useChildLink(code: $code) { name } }", as: other_parent, code:)

      expect(body.dig("errors", 0, "extensions", "code")).to eq("FEATURE_UNAVAILABLE")
      expect(kid.households).to eq([ home ])
    end

    it "lets only their parents there set it" do
      body = gql(<<~GQL, as: housemate, id: kid.id, h: home.id)
        mutation($id: ID!, $h: ID!) { setChildCustody(id: $id, householdId: $h, custody: null) { id } }
      GQL
      expect(body.dig("errors", 0, "message")).to eq("Only Sam's parents can do that")
    end
  end

  describe "a kid's custody on the free plan" do
    let(:on_plus) { false }
    let!(:kid) { add_child("Sam") }

    it "is refused, though their code can still be made for a home on Plus" do
      body = gql(<<~GQL, id: kid.id, h: home.id)
        mutation($id: ID!, $h: ID!) { setChildCustody(id: $id, householdId: $h, custody: { pattern: weekdays, weekdays: [5, 6] }) { id } }
      GQL
      expect(body.dig("errors", 0, "extensions", "code")).to eq("FEATURE_UNAVAILABLE")
      expect(gql("mutation($id: ID!) { createChildLink(id: $id) { code } }", id: kid.id).dig("data", "createChildLink", "code")).to be_present
    end
  end

  describe "reminders about a kid's tasks" do
    let!(:kid) { add_child("Sam") }

    it "go to their parents, saying whose they are, and not to the kid" do
      travel_to Time.find_zone("America/New_York").local(2026, 12, 10, 10)
      task_for(kid, next_due_at: 1.day.ago)

      TaskReminder.send_due!
      expect(parent.notifications.map(&:message)).to eq([ "Sam's “Make your bed” in Home is 1 day overdue." ])
      expect(kid.notifications).to be_empty
      expect(housemate.notifications).to be_empty
    end
  end

  describe "a babysitter's care sheet" do
    let!(:kid) { add_child("Sam Smith", birthday: 6.years.ago.to_date.iso8601) }

    it "shows the kids on the trip by first name and age, until the end of its last day" do
      kid.child_profile.update!(allergies: "Peanuts", routine: [ { task: "Bed", time: "7:30 PM" } ])
      trip = gql(<<~GQL, kids: [ kid.id ], today: Date.current.iso8601).dig("data", "createCareTrip")
        mutation($kids: [ID!], $today: ISO8601Date!) {
          createCareTrip(sitterName: "Jo", startsOn: $today, endsOn: $today, petIds: [], childIds: $kids) { shareToken children { name } }
        }
      GQL
      expect(trip["children"]).to eq([ { "name" => "Sam Smith" } ])

      sheet = gql("query($t: String!) { careSheet(token: $t) { children { name age allergies routine { task } } } }",
        as: nil, t: trip["shareToken"])
      expect(sheet.dig("data", "careSheet", "children")).to eq(
        [ { "name" => "Sam", "age" => 6, "allergies" => "Peanuts", "routine" => [ { "task" => "Bed" } ] } ]
      )

      travel 1.day
      expect(gql("query($t: String!) { careSheet(token: $t) { sitterName } }", as: nil, t: trip["shareToken"]).dig("data", "careSheet"))
        .to be_nil
    end

    it "needs a pet or a kid" do
      body = gql('mutation { createCareTrip(sitterName: "Jo", startsOn: "2026-12-20", endsOn: "2026-12-21", petIds: []) { id } }')
      expect(body.dig("errors", 0, "message")).to eq("Choose at least one pet or kid")
    end
  end

  describe "when grown-ups go" do
    let!(:kid) { add_child("Sam") }

    it "deletes the household when the last grown-up leaves, with kids who were only there" do
      housemate.destroy!
      gql("mutation($id: ID!) { leaveHousehold(id: $id) }", id: home.id)
      expect(Household.exists?(home.id)).to be(false)
      expect(User.exists?(kid.id)).to be(false)
    end

    it "deletes kids whose only parent deletes their account" do
      home.update!(owner: housemate)
      parent.destroy_account!
      expect(User.exists?(kid.id)).to be(false)
      expect(home.reload.users).to eq([ housemate ])
    end

    it "keeps kids who have another parent" do
      Guardianship.create!(child: kid, guardian: housemate)
      home.update!(owner: housemate)
      parent.destroy_account!
      expect(kid.reload.guardians).to eq([ housemate ])
    end

    it "takes a kid out of a household, deleting one in no other" do
      item = task_for(kid)
      expect(gql("mutation($id: ID!, $h: ID!) { removeChild(id: $id, householdId: $h) }", id: kid.id, h: home.id).dig("data", "removeChild"))
        .to be(true)
      expect(User.exists?(kid.id)).to be(false)
      expect(item.reload.assignee_ids).to eq([])
    end

    it "doesn't offer kids as the household's new owner" do
      housemate
      body = gql("mutation($id: ID!, $o: ID!) { leaveHousehold(id: $id, newOwnerId: $o) }", id: home.id, o: kid.id)
      expect(body.dig("errors", 0, "message")).to eq("Choose a new owner from the other members before leaving")
    end
  end
end
