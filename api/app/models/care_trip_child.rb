# == Schema Information
#
# Table name: care_trip_children
#
#  id           :bigint           not null, primary key
#  care_trip_id :bigint           not null
#  child_id     :bigint           not null
#
# Indexes
#
#  index_care_trip_children_on_care_trip_id_and_child_id  (care_trip_id,child_id) UNIQUE
#  index_care_trip_children_on_child_id                   (child_id)
#
# Foreign Keys
#
#  fk_rails_...  (care_trip_id => care_trips.id) ON DELETE => cascade
#  fk_rails_...  (child_id => users.id) ON DELETE => cascade
#
class CareTripChild < ApplicationRecord
  belongs_to :care_trip
  belongs_to :child, class_name: "User"
end
