class CareTripChild < ApplicationRecord
  belongs_to :care_trip
  belongs_to :child, class_name: "User"
end
