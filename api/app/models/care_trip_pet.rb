# == Schema Information
#
# Table name: care_trip_pets
#
#  id           :bigint           not null, primary key
#  care_trip_id :bigint           not null
#  pet_id       :bigint           not null
#
# Indexes
#
#  index_care_trip_pets_on_care_trip_id_and_pet_id  (care_trip_id,pet_id) UNIQUE
#  index_care_trip_pets_on_pet_id                   (pet_id)
#
# Foreign Keys
#
#  fk_rails_...  (care_trip_id => care_trips.id) ON DELETE => cascade
#  fk_rails_...  (pet_id => pets.id) ON DELETE => cascade
#
class CareTripPet < ApplicationRecord
  belongs_to :care_trip
  belongs_to :pet
end
