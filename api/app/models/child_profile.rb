# What anyone looking after a kid needs to know (User#child?): one per kid, shared by every
# household they're in. Their parents change it; anyone in those households can see it, and a
# babysitter's care sheet shows it (CareTrip).
# == Schema Information
#
# Table name: child_profiles
#
#  id             :bigint           not null, primary key
#  allergies      :string
#  birthday       :date
#  contacts       :jsonb            not null
#  medications    :jsonb            not null
#  needs_approval :boolean          default(TRUE), not null
#  notes          :jsonb            not null
#  routine        :jsonb            not null
#  school         :jsonb            not null
#  created_at     :datetime         not null
#  updated_at     :datetime         not null
#  user_id        :bigint           not null
#
# Indexes
#
#  index_child_profiles_on_user_id  (user_id) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
class ChildProfile < ApplicationRecord
  belongs_to :user

  normalizes :allergies, with: ->(value) { value.strip.presence }
  include CareLists
  care_lists(
    medications: %w[name dose schedule notes],
    routine: %w[task time],
    contacts: %w[name role phone address notes],
    school: %w[item details]
  )

  validates :allergies, length: { maximum: CareLists::MAX_TEXT }
  validate { errors.add(:birthday, "can't be in the future") if birthday && birthday > Date.current }

  # Whole years old on `today`; nil without a birthday
  def age(today = Date.current)
    return unless birthday

    today.year - birthday.year - ((today.month * 100 + today.day) < (birthday.month * 100 + birthday.day) ? 1 : 0)
  end
end
