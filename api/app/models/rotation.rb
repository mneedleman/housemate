# == Schema Information
#
# Table name: rotations
#
#  id               :bigint           not null, primary key
#  completion_count :integer          default(0), not null
#  current_index    :integer          default(0), not null
#  user_ids         :integer          default([]), not null, is an Array
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  timeline_item_id :bigint           not null
#
# Indexes
#
#  index_rotations_on_timeline_item_id  (timeline_item_id) UNIQUE
#  index_rotations_on_user_ids          (user_ids) USING gin
#
# Foreign Keys
#
#  fk_rails_...  (timeline_item_id => timeline_items.id) ON DELETE => cascade
#
# Takes turns at a task: completing it passes it to the next person in user_ids, in order.
# current_index says whose turn it is, and the task's assignee is always that person.
class Rotation < ApplicationRecord
  # Kept while the task is in the recovery bin; the database deletes it with the task for good
  belongs_to :timeline_item, -> { with_deleted }, inverse_of: :rotation

  validates :current_index, numericality: { greater_than_or_equal_to: 0 }
  validate :takes_two
  validate :current_index_in_range
  validate :members_of_household
  validate :not_private
  validate :not_one_off

  scope :with_member, ->(user) { where("user_ids @> ARRAY[?]::integer[]", user.id) }

  def current_user_id = user_ids[current_index]

  # Whose turn it is next, without passing it on
  def next_user_id = user_ids[(current_index + 1) % user_ids.size]

  # Passes the task to the next person in line
  def advance!
    update!(current_index: (current_index + 1) % user_ids.size, completion_count: completion_count + 1)
    timeline_item.update!(assignee_id: current_user_id)
  end

  # Takes back an advance!, handing the task back to whoever had it
  def step_back!
    update!(current_index: (current_index - 1) % user_ids.size, completion_count: [ completion_count - 1, 0 ].max)
    timeline_item.update!(assignee_id: current_user_id)
  end

  # Takes someone out of the rotation (they left the household or deleted their account). If it
  # was their turn, it passes to whoever was next. With nobody left to take turns with, the
  # rotation ends and the one person left keeps the task.
  def remove_member!(user)
    return unless (position = user_ids.index(user.id))

    remaining = user_ids - [ user.id ]
    if remaining.size < 2
      destroy!
      timeline_item.update!(assignee_id: remaining.first) if timeline_item.assignee_id == user.id
      return
    end

    # Whoever's turn it is keeps it; if it was theirs, the next person (now at their position) gets it
    index = position < current_index ? current_index - 1 : current_index
    update!(user_ids: remaining, current_index: index % remaining.size)
    timeline_item.update!(assignee_id: current_user_id)
  end

  private

  def takes_two
    errors.add(:base, "A rotation needs at least two different people") if user_ids.uniq.size < 2
    errors.add(:base, "Someone can only be in a rotation once") if user_ids.uniq.size != user_ids.size
  end

  def current_index_in_range
    errors.add(:current_index, "is past the end of the rotation") if current_index && current_index >= user_ids.size
  end

  def members_of_household
    return if timeline_item.nil?
    return if (user_ids - timeline_item.household.users.ids).empty?

    errors.add(:base, "Everyone in a rotation must be a member of the household")
  end

  # A private task is only ever its owner's, so there's no one to take turns with
  def not_private
    errors.add(:base, "A private task can't rotate") if timeline_item&.private?
  end

  # Done once, a one-off has no next turn to pass on
  def not_one_off
    errors.add(:base, "A task that doesn't repeat can't take turns") if timeline_item&.one_off?
  end
end
