# What's been paid for, by a household (its plan) or by one person (a plan or an add-on of their
# own). Plans (app/lib/plans.rb) says what each product includes. Rows come from a system admin
# for now (rails plans:grant), and later from billing webhooks, which set source and external_id.
class CreateEntitlements < ActiveRecord::Migration[8.1]
  def change
    create_table :entitlements do |t|
      t.references :owner, polymorphic: true, null: false
      # A key of Plans::PRODUCTS: "plus", or an add-on like "addon:kids"
      t.string :product, null: false
      # manual (granted by a system admin), or the billing service it came from
      t.string :source, null: false, default: "manual"
      t.string :external_id
      t.datetime :starts_at, null: false
      # Open-ended when null
      t.datetime :ends_at
      t.text :note
      t.timestamps
    end
    add_index :entitlements, [ :source, :external_id ], unique: true, where: "external_id IS NOT NULL"
    add_check_constraint :entitlements, "owner_type IN ('Household', 'User')", name: "entitlements_owner_type"
    add_check_constraint :entitlements, "ends_at IS NULL OR ends_at > starts_at", name: "entitlements_ends_after_start"
  end
end
