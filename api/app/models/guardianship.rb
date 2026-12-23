# A kid's parent (or other grown-up responsible for them). Parents change the kid's profile and
# where they live; reminders about the kid's tasks and tasks waiting to be checked go to them.
# == Schema Information
#
# Table name: guardianships
#
#  id          :bigint           not null, primary key
#  created_at  :datetime         not null
#  child_id    :bigint           not null
#  guardian_id :bigint           not null
#
# Indexes
#
#  index_guardianships_on_child_id                  (child_id)
#  index_guardianships_on_guardian_id_and_child_id  (guardian_id,child_id) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (child_id => users.id) ON DELETE => cascade
#  fk_rails_...  (guardian_id => users.id) ON DELETE => cascade
#
class Guardianship < ApplicationRecord
  belongs_to :child, class_name: "User"
  belongs_to :guardian, class_name: "User"

  validate { errors.add(:child, "must be a kid") unless child&.child? }
  validate { errors.add(:guardian, "can't be a kid") if guardian&.child? }
end
