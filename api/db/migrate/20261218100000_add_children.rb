# Kids in a household (see User#child?): profiles without an account, who can be given tasks and
# take turns like anyone else. Their parents (guardianships) look after them: kids never sign in,
# so they tick off their tasks on a parent's device, and a grown-up checks them (task_submissions).
# A kid can live in two households (shared custody): when they're in each is set per membership.
class AddChildren < ActiveRecord::Migration[8.1]
  def change
    # No email or password: a kid can't sign in
    add_column :users, :child, :boolean, default: false, null: false
    change_column_null :users, :email, true
    change_column_null :users, :password_digest, true
    add_check_constraint :users, "child OR (email IS NOT NULL AND password_digest IS NOT NULL)",
      name: "users_adults_sign_in"

    # Shared between every household the kid is in, like the kid
    create_table :child_profiles do |t|
      t.references :user, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.date :birthday
      t.string :allergies
      # Tasks they tick off wait for a grown-up to check them before they count
      t.boolean :needs_approval, default: true, null: false
      t.jsonb :medications, default: [], null: false
      t.jsonb :routine, default: [], null: false
      t.jsonb :contacts, default: [], null: false
      t.jsonb :school, default: [], null: false
      t.jsonb :notes, default: [], null: false
      t.timestamps
    end

    create_table :guardianships do |t|
      t.references :child, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
      t.references :guardian, null: false, index: false, foreign_key: { to_table: :users, on_delete: :cascade }
      t.datetime :created_at, null: false
    end
    add_index :guardianships, [ :guardian_id, :child_id ], unique: true

    # When a kid is here, for a kid who splits their time between households (Custody); null: always
    add_column :households_users, :custody, :jsonb

    # Steps within a task, ticked off one at a time; cleared each time it's due again
    add_column :timeline_items, :checklist, :jsonb, default: [], null: false
    add_column :timeline_items, :checklist_done, :integer, array: true, default: [], null: false
    # What doing it earns, for kids' allowance; null: nothing
    add_column :timeline_items, :points, :integer
    # What a completion earned, as the task stood then
    add_column :timeline_item_instances, :points, :integer

    # A kid saying they've done a task, waiting for a grown-up to check it
    create_table :task_submissions do |t|
      t.references :timeline_item, null: false, foreign_key: { on_delete: :cascade }
      t.references :child, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
      # The due date they saw, so an approval completes that one and no other
      t.datetime :was_due_at
      t.datetime :submitted_at, null: false
      # pending, approved, returned (sent back with a note) or withdrawn
      t.string :status, null: false, default: "pending"
      t.text :note
      t.references :reviewed_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.datetime :reviewed_at
      t.timestamps
    end
    add_index :task_submissions, :timeline_item_id, unique: true, where: "status = 'pending'",
      name: "index_task_submissions_one_pending_per_task"

    # What a point is worth here, in cents; null: points aren't money
    add_column :households, :point_value_cents, :integer

    # Points a kid has been paid out (or has spent on a reward)
    create_table :allowance_payouts do |t|
      t.references :household, null: false, foreign_key: { on_delete: :cascade }
      t.references :child, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
      t.integer :points, null: false
      t.integer :amount_cents
      t.string :note
      t.references :paid_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.datetime :created_at, null: false
    end

    # A code a kid's parent gives the other parent, to add the kid to their household too
    create_table :child_links do |t|
      t.references :child, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
      t.references :created_by, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
      t.string :code_digest, null: false, index: { unique: true }
      t.datetime :expires_at, null: false
      t.datetime :used_at
      t.references :used_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.datetime :created_at, null: false
    end

    # A babysitter's care sheet covers kids as well as pets
    create_table :care_trip_children do |t|
      t.references :care_trip, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :child, null: false, foreign_key: { to_table: :users, on_delete: :cascade }
    end
    add_index :care_trip_children, [ :care_trip_id, :child_id ], unique: true
  end
end
