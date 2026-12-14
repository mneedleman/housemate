# Pets a household shares, with the care info a sitter needs, and trips during which someone
# else looks after them (see Pet and CareTrip)
class CreatePetsAndCareTrips < ActiveRecord::Migration[8.1]
  def change
    create_table :pets do |t|
      t.references :household, null: false, foreign_key: { on_delete: :cascade }
      # Who added it; blank once their account is deleted
      t.references :user, foreign_key: { on_delete: :nullify }
      t.string :name, null: false
      t.string :species, null: false
      t.string :breed
      t.date :birthday
      t.string :weight
      t.string :allergies
      t.string :microchip
      # Ordered lists, edited a whole section at a time (see Pet::LISTS)
      t.jsonb :feeding, null: false, default: []
      t.jsonb :medications, null: false, default: []
      t.jsonb :routine, null: false, default: []
      t.jsonb :contacts, null: false, default: []
      t.jsonb :supplies, null: false, default: []
      t.jsonb :notes, null: false, default: []

      t.timestamps
    end

    create_table :care_trips do |t|
      t.references :household, null: false, foreign_key: { on_delete: :cascade }
      t.references :user, foreign_key: { on_delete: :nullify }
      t.string :sitter_name, null: false
      t.string :sitter_phone
      t.date :starts_on, null: false
      t.date :ends_on, null: false
      t.text :message
      # Opens the read-only care sheet without an account (see CareTrip#share_token)
      t.string :share_token, null: false

      t.timestamps
    end
    add_index :care_trips, :share_token, unique: true
    add_index :care_trips, [ :household_id, :ends_on ]

    create_table :care_trip_pets do |t|
      t.references :care_trip, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.references :pet, null: false, foreign_key: { on_delete: :cascade }
    end
    add_index :care_trip_pets, [ :care_trip_id, :pet_id ], unique: true
  end
end
