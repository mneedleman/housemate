# A kid's parent (or other grown-up responsible for them). Parents change the kid's profile and
# where they live; reminders about the kid's tasks and tasks waiting to be checked go to them.
class Guardianship < ApplicationRecord
  belongs_to :child, class_name: "User"
  belongs_to :guardian, class_name: "User"

  validate { errors.add(:child, "must be a kid") unless child&.child? }
  validate { errors.add(:guardian, "can't be a kid") if guardian&.child? }
end
