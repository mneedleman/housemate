# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_23_120000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "allowance_payouts", force: :cascade do |t|
    t.bigint "household_id", null: false
    t.bigint "child_id", null: false
    t.integer "points", null: false
    t.integer "amount_cents"
    t.string "note"
    t.bigint "paid_by_id"
    t.datetime "created_at", null: false
    t.index ["child_id"], name: "index_allowance_payouts_on_child_id"
    t.index ["household_id"], name: "index_allowance_payouts_on_household_id"
    t.index ["paid_by_id"], name: "index_allowance_payouts_on_paid_by_id"
  end

  create_table "care_trip_children", force: :cascade do |t|
    t.bigint "care_trip_id", null: false
    t.bigint "child_id", null: false
    t.index ["care_trip_id", "child_id"], name: "index_care_trip_children_on_care_trip_id_and_child_id", unique: true
    t.index ["child_id"], name: "index_care_trip_children_on_child_id"
  end

  create_table "care_trip_pets", force: :cascade do |t|
    t.bigint "care_trip_id", null: false
    t.bigint "pet_id", null: false
    t.index ["care_trip_id", "pet_id"], name: "index_care_trip_pets_on_care_trip_id_and_pet_id", unique: true
    t.index ["pet_id"], name: "index_care_trip_pets_on_pet_id"
  end

  create_table "care_trips", force: :cascade do |t|
    t.bigint "household_id", null: false
    t.bigint "user_id"
    t.string "sitter_name", null: false
    t.string "sitter_phone"
    t.date "starts_on", null: false
    t.date "ends_on", null: false
    t.text "message"
    t.string "share_token", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["household_id", "ends_on"], name: "index_care_trips_on_household_id_and_ends_on"
    t.index ["household_id"], name: "index_care_trips_on_household_id"
    t.index ["share_token"], name: "index_care_trips_on_share_token", unique: true
    t.index ["user_id"], name: "index_care_trips_on_user_id"
  end

  create_table "child_links", force: :cascade do |t|
    t.bigint "child_id", null: false
    t.bigint "created_by_id", null: false
    t.string "code_digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "used_at"
    t.bigint "used_by_id"
    t.datetime "created_at", null: false
    t.index ["child_id"], name: "index_child_links_on_child_id"
    t.index ["code_digest"], name: "index_child_links_on_code_digest", unique: true
    t.index ["created_by_id"], name: "index_child_links_on_created_by_id"
    t.index ["used_by_id"], name: "index_child_links_on_used_by_id"
  end

  create_table "child_profiles", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.date "birthday"
    t.string "allergies"
    t.boolean "needs_approval", default: true, null: false
    t.jsonb "medications", default: [], null: false
    t.jsonb "routine", default: [], null: false
    t.jsonb "contacts", default: [], null: false
    t.jsonb "school", default: [], null: false
    t.jsonb "notes", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_child_profiles_on_user_id", unique: true
  end

  create_table "entitlements", force: :cascade do |t|
    t.string "owner_type", null: false
    t.bigint "owner_id", null: false
    t.string "product", null: false
    t.string "source", default: "manual", null: false
    t.string "external_id"
    t.datetime "starts_at", null: false
    t.datetime "ends_at"
    t.text "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_type", "owner_id"], name: "index_entitlements_on_owner"
    t.index ["source", "external_id"], name: "index_entitlements_on_source_and_external_id", unique: true, where: "(external_id IS NOT NULL)"
    t.check_constraint "ends_at IS NULL OR ends_at > starts_at", name: "entitlements_ends_after_start"
    t.check_constraint "owner_type::text = ANY (ARRAY['Household'::character varying, 'User'::character varying]::text[])", name: "entitlements_owner_type"
  end

  create_table "flipper_features", force: :cascade do |t|
    t.string "key", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_flipper_features_on_key", unique: true
  end

  create_table "flipper_gates", force: :cascade do |t|
    t.string "feature_key", null: false
    t.string "key", null: false
    t.text "value"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["feature_key", "key", "value"], name: "index_flipper_gates_on_feature_key_and_key_and_value", unique: true
  end

  create_table "guardianships", force: :cascade do |t|
    t.bigint "child_id", null: false
    t.bigint "guardian_id", null: false
    t.datetime "created_at", null: false
    t.index ["child_id"], name: "index_guardianships_on_child_id"
    t.index ["guardian_id", "child_id"], name: "index_guardianships_on_guardian_id_and_child_id", unique: true
  end

  create_table "households", force: :cascade do |t|
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "owner_id"
    t.integer "point_value_cents"
    t.index ["owner_id"], name: "index_households_on_owner_id"
  end

  create_table "households_users", id: false, force: :cascade do |t|
    t.bigint "household_id"
    t.bigint "user_id"
    t.boolean "reminders_muted", default: false, null: false
    t.jsonb "custody"
    t.index ["household_id"], name: "index_households_users_on_household_id"
    t.index ["user_id"], name: "index_households_users_on_user_id"
  end

  create_table "invitations", force: :cascade do |t|
    t.bigint "household_id", null: false
    t.bigint "inviter_id", null: false
    t.string "email", null: false
    t.string "token_digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "accepted_at"
    t.bigint "accepted_by_id"
    t.datetime "canceled_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["accepted_by_id"], name: "index_invitations_on_accepted_by_id"
    t.index ["household_id", "email"], name: "index_invitations_open_per_household_email", unique: true, where: "((accepted_at IS NULL) AND (canceled_at IS NULL))"
    t.index ["household_id"], name: "index_invitations_on_household_id"
    t.index ["inviter_id"], name: "index_invitations_on_inviter_id"
    t.index ["token_digest"], name: "index_invitations_on_token_digest", unique: true
  end

  create_table "leftovers", force: :cascade do |t|
    t.string "name"
    t.bigint "user_id"
    t.bigint "household_id", null: false
    t.string "allergens"
    t.datetime "use_by"
    t.datetime "trash_by"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "deleted_at"
    t.index ["deleted_at"], name: "index_leftovers_on_deleted_at"
    t.index ["household_id"], name: "index_leftovers_on_household_id"
    t.index ["user_id"], name: "index_leftovers_on_user_id"
  end

  create_table "native_push_tokens", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "token", null: false
    t.string "platform", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["token"], name: "index_native_push_tokens_on_token", unique: true
    t.index ["user_id"], name: "index_native_push_tokens_on_user_id"
  end

  create_table "notifications", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "household_id"
    t.bigint "actor_id"
    t.string "kind", null: false
    t.jsonb "params", default: {}, null: false
    t.datetime "read_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["actor_id"], name: "index_notifications_on_actor_id"
    t.index ["household_id"], name: "index_notifications_on_household_id"
    t.index ["user_id", "created_at"], name: "index_notifications_on_user_id_and_created_at"
    t.index ["user_id"], name: "index_notifications_on_user_id"
  end

  create_table "paused_due_dates", force: :cascade do |t|
    t.bigint "timeline_item_id", null: false
    t.bigint "pause_id", null: false
    t.datetime "due_at", null: false
    t.datetime "moved_to", null: false
    t.datetime "created_at", null: false
    t.index ["pause_id"], name: "index_paused_due_dates_on_pause_id"
    t.index ["timeline_item_id"], name: "index_paused_due_dates_on_timeline_item_id"
  end

  create_table "pauses", force: :cascade do |t|
    t.bigint "household_id"
    t.bigint "user_id"
    t.bigint "created_by_id"
    t.date "starts_on", null: false
    t.date "ends_on", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_by_id"], name: "index_pauses_on_created_by_id"
    t.index ["ends_on"], name: "index_pauses_on_ends_on"
    t.index ["household_id"], name: "index_pauses_on_household_id"
    t.index ["user_id"], name: "index_pauses_on_user_id"
    t.check_constraint "num_nonnulls(household_id, user_id) = 1", name: "pauses_household_or_user"
  end

  create_table "pets", force: :cascade do |t|
    t.bigint "household_id", null: false
    t.bigint "user_id"
    t.string "name", null: false
    t.string "species", null: false
    t.string "breed"
    t.date "birthday"
    t.string "weight"
    t.string "allergies"
    t.string "microchip"
    t.jsonb "feeding", default: [], null: false
    t.jsonb "medications", default: [], null: false
    t.jsonb "routine", default: [], null: false
    t.jsonb "contacts", default: [], null: false
    t.jsonb "supplies", default: [], null: false
    t.jsonb "notes", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["household_id"], name: "index_pets_on_household_id"
    t.index ["user_id"], name: "index_pets_on_user_id"
  end

  create_table "push_subscriptions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "endpoint", null: false
    t.string "p256dh", null: false
    t.string "auth", null: false
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["endpoint"], name: "index_push_subscriptions_on_endpoint", unique: true
    t.index ["user_id"], name: "index_push_subscriptions_on_user_id"
  end

  create_table "rotations", force: :cascade do |t|
    t.bigint "timeline_item_id", null: false
    t.integer "current_index", default: 0, null: false
    t.integer "completion_count", default: 0, null: false
    t.integer "user_ids", default: [], null: false, array: true
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["timeline_item_id"], name: "index_rotations_on_timeline_item_id", unique: true
    t.index ["user_ids"], name: "index_rotations_on_user_ids", using: :gin
  end

  create_table "shopping_items", force: :cascade do |t|
    t.bigint "household_id", null: false
    t.bigint "user_id"
    t.bigint "bought_by_id"
    t.string "name", null: false
    t.string "note"
    t.datetime "bought_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["bought_by_id"], name: "index_shopping_items_on_bought_by_id"
    t.index ["household_id", "bought_at"], name: "index_shopping_items_on_household_id_and_bought_at"
    t.index ["household_id"], name: "index_shopping_items_on_household_id"
    t.index ["user_id"], name: "index_shopping_items_on_user_id"
  end

  create_table "suggestions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "household_id", null: false
    t.bigint "timeline_item_id"
    t.string "kind", null: false
    t.string "status", default: "pending", null: false
    t.jsonb "change", default: {}, null: false
    t.jsonb "previous", default: {}, null: false
    t.jsonb "evidence", default: {}, null: false
    t.float "score", default: 0.0, null: false
    t.datetime "shown_at"
    t.datetime "acted_at"
    t.jsonb "outcome"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.jsonb "features", default: {}, null: false
    t.index "user_id, kind, COALESCE(timeline_item_id, (0)::bigint)", name: "index_suggestions_one_pending", unique: true, where: "((status)::text = 'pending'::text)"
    t.index ["household_id"], name: "index_suggestions_on_household_id"
    t.index ["timeline_item_id"], name: "index_suggestions_on_timeline_item_id"
    t.index ["user_id", "status"], name: "index_suggestions_on_user_id_and_status"
  end

  create_table "task_reminder_mutes", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "timeline_item_id", null: false
    t.datetime "created_at", null: false
    t.index ["timeline_item_id"], name: "index_task_reminder_mutes_on_timeline_item_id"
    t.index ["user_id", "timeline_item_id"], name: "index_task_reminder_mutes_on_user_id_and_timeline_item_id", unique: true
  end

  create_table "task_reminders", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "timeline_item_id", null: false
    t.string "stage", null: false
    t.datetime "due_at", null: false
    t.datetime "created_at", null: false
    t.index ["timeline_item_id"], name: "index_task_reminders_on_timeline_item_id"
    t.index ["user_id", "timeline_item_id", "stage", "due_at"], name: "index_task_reminders_once_per_due_date", unique: true
  end

  create_table "task_submissions", force: :cascade do |t|
    t.bigint "timeline_item_id", null: false
    t.bigint "child_id", null: false
    t.datetime "was_due_at"
    t.datetime "submitted_at", null: false
    t.string "status", default: "pending", null: false
    t.text "note"
    t.bigint "reviewed_by_id"
    t.datetime "reviewed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["child_id"], name: "index_task_submissions_on_child_id"
    t.index ["reviewed_by_id"], name: "index_task_submissions_on_reviewed_by_id"
    t.index ["timeline_item_id"], name: "index_task_submissions_on_timeline_item_id"
    t.index ["timeline_item_id"], name: "index_task_submissions_one_pending_per_task", unique: true, where: "((status)::text = 'pending'::text)"
  end

  create_table "timeline_item_instances", force: :cascade do |t|
    t.bigint "timeline_item_id", null: false
    t.datetime "completed_at"
    t.datetime "scheduled_for"
    t.datetime "skipped_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id"
    t.datetime "snoozed_at"
    t.datetime "snoozed_until"
    t.integer "assignee_ids", default: [], null: false, array: true
    t.integer "points"
    t.index ["timeline_item_id", "scheduled_for"], name: "idx_on_timeline_item_id_scheduled_for_0662a50ee2"
    t.index ["user_id", "created_at"], name: "index_timeline_item_instances_on_user_id_and_created_at"
  end

  create_table "timeline_items", force: :cascade do |t|
    t.string "title", null: false
    t.text "body"
    t.datetime "last_completed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id"
    t.bigint "household_id", null: false
    t.datetime "next_due_at"
    t.datetime "deleted_at"
    t.boolean "private", default: false, null: false
    t.string "due_time"
    t.string "time_zone"
    t.integer "assignee_ids", default: [], null: false, array: true
    t.datetime "paused_at"
    t.datetime "paused_until"
    t.jsonb "schedule"
    t.string "request_id"
    t.jsonb "checklist", default: [], null: false
    t.integer "checklist_done", default: [], null: false, array: true
    t.integer "points"
    t.index ["assignee_ids"], name: "index_timeline_items_on_assignee_ids", using: :gin
    t.index ["deleted_at"], name: "index_timeline_items_on_deleted_at"
    t.index ["household_id"], name: "index_timeline_items_on_household_id"
    t.index ["user_id", "request_id"], name: "index_timeline_items_on_user_id_and_request_id", unique: true, where: "(request_id IS NOT NULL)"
    t.index ["user_id"], name: "index_timeline_items_on_user_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "password_digest"
    t.string "name"
    t.string "email"
    t.json "tokens"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "household_id"
    t.datetime "email_verified_at"
    t.integer "auth_version", default: 0, null: false
    t.boolean "dynamic_item_colors", default: false, null: false
    t.integer "notification_hour", default: 9, null: false
    t.string "time_zone"
    t.boolean "notify_overdue_1_day", default: true, null: false
    t.boolean "notify_overdue_5_days", default: true, null: false
    t.boolean "time_zone_manual", default: false, null: false
    t.datetime "reminders_prompt_dismissed_at"
    t.datetime "last_seen_at"
    t.boolean "suggestions_enabled", default: true, null: false
    t.string "terms_accepted_version"
    t.datetime "terms_accepted_at"
    t.boolean "child", default: false, null: false
    t.boolean "system_admin", default: false, null: false
    t.integer "admin_sign_in_count", default: 0, null: false
    t.datetime "admin_signed_in_at"
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["household_id"], name: "index_users_on_household_id"
    t.check_constraint "child OR email IS NOT NULL AND password_digest IS NOT NULL", name: "users_adults_sign_in"
  end

  add_foreign_key "allowance_payouts", "households", on_delete: :cascade
  add_foreign_key "allowance_payouts", "users", column: "child_id", on_delete: :cascade
  add_foreign_key "allowance_payouts", "users", column: "paid_by_id", on_delete: :nullify
  add_foreign_key "care_trip_children", "care_trips", on_delete: :cascade
  add_foreign_key "care_trip_children", "users", column: "child_id", on_delete: :cascade
  add_foreign_key "care_trip_pets", "care_trips", on_delete: :cascade
  add_foreign_key "care_trip_pets", "pets", on_delete: :cascade
  add_foreign_key "care_trips", "households", on_delete: :cascade
  add_foreign_key "care_trips", "users", on_delete: :nullify
  add_foreign_key "child_links", "users", column: "child_id", on_delete: :cascade
  add_foreign_key "child_links", "users", column: "created_by_id", on_delete: :cascade
  add_foreign_key "child_links", "users", column: "used_by_id", on_delete: :nullify
  add_foreign_key "child_profiles", "users", on_delete: :cascade
  add_foreign_key "guardianships", "users", column: "child_id", on_delete: :cascade
  add_foreign_key "guardianships", "users", column: "guardian_id", on_delete: :cascade
  add_foreign_key "households", "users", column: "owner_id"
  add_foreign_key "invitations", "households"
  add_foreign_key "invitations", "users", column: "accepted_by_id"
  add_foreign_key "invitations", "users", column: "inviter_id"
  add_foreign_key "leftovers", "households"
  add_foreign_key "leftovers", "users"
  add_foreign_key "native_push_tokens", "users", on_delete: :cascade
  add_foreign_key "notifications", "households"
  add_foreign_key "notifications", "users"
  add_foreign_key "notifications", "users", column: "actor_id"
  add_foreign_key "paused_due_dates", "pauses", on_delete: :cascade
  add_foreign_key "paused_due_dates", "timeline_items", on_delete: :cascade
  add_foreign_key "pauses", "households", on_delete: :cascade
  add_foreign_key "pauses", "users", column: "created_by_id", on_delete: :nullify
  add_foreign_key "pauses", "users", on_delete: :cascade
  add_foreign_key "pets", "households", on_delete: :cascade
  add_foreign_key "pets", "users", on_delete: :nullify
  add_foreign_key "push_subscriptions", "users", on_delete: :cascade
  add_foreign_key "rotations", "timeline_items", on_delete: :cascade
  add_foreign_key "shopping_items", "households", on_delete: :cascade
  add_foreign_key "shopping_items", "users", column: "bought_by_id", on_delete: :nullify
  add_foreign_key "shopping_items", "users", on_delete: :nullify
  add_foreign_key "suggestions", "households", on_delete: :cascade
  add_foreign_key "suggestions", "timeline_items", on_delete: :cascade
  add_foreign_key "suggestions", "users", on_delete: :cascade
  add_foreign_key "task_reminder_mutes", "timeline_items", on_delete: :cascade
  add_foreign_key "task_reminder_mutes", "users", on_delete: :cascade
  add_foreign_key "task_reminders", "timeline_items", on_delete: :cascade
  add_foreign_key "task_reminders", "users", on_delete: :cascade
  add_foreign_key "task_submissions", "timeline_items", on_delete: :cascade
  add_foreign_key "task_submissions", "users", column: "child_id", on_delete: :cascade
  add_foreign_key "task_submissions", "users", column: "reviewed_by_id", on_delete: :nullify
  add_foreign_key "timeline_item_instances", "timeline_items"
  add_foreign_key "timeline_item_instances", "users", on_delete: :nullify
  add_foreign_key "timeline_items", "households"
  add_foreign_key "timeline_items", "users"
  add_foreign_key "users", "households"
end
