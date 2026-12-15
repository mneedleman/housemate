# Who did what in a household over the last `days` days, and how often tasks were done on time,
# from their history (TimelineItemInstance). Only what `viewer` can see counts: housemates'
# private tasks are left out. Completions of tasks since deleted still count for whoever did them.
class HouseholdStats
  PERIODS = [ 7, 30, 90, 365 ].freeze

  Counts = Struct.new(:done, :done_on_time, :done_with_due_date, :skipped, :snoozed, keyword_init: true)
  Person = Struct.new(:user, :share, *Counts.members, keyword_init: true)
  Task = Struct.new(:task, *Counts.members, keyword_init: true)

  attr_reader :household, :days, :since

  def initialize(household:, viewer:, days:, now: Time.current)
    raise ArgumentError, "days must be one of #{PERIODS.join(', ')}" unless PERIODS.include?(days)

    @household = household
    @viewer = viewer
    @days = days
    @since = now - days.days
    @now = now
  end

  def done = totals.done
  def done_on_time = totals.done_on_time
  def done_with_due_date = totals.done_with_due_date

  def people
    by_user = instances.group_by(&:user_id)
    household.users.map do |user|
      counts = counts_for(by_user.fetch(user.id, []))
      Person.new(user:, share: done.zero? ? 0.0 : counts.done.fdiv(done), **counts.to_h)
    end.sort_by { |person| [ -person.done, person.user.name.to_s ] }
  end

  def tasks
    instances.group_by(&:timeline_item).reject { |item, _| item.deleted? }
      .map { |item, list| Task.new(task: item, **counts_for(list).to_h) }
      .sort_by { |task| [ -task.done, task.task.title.downcase ] }
  end

  private

  def instances
    @instances ||= TimelineItemInstance
      .where(timeline_item_id: TimelineItem.with_deleted.where(household:).visible_to(@viewer).select(:id))
      .happened(@since..@now)
      .includes(:timeline_item)
      .to_a
  end

  def totals = @totals ||= counts_for(instances)

  def counts_for(list)
    completions = list.select(&:completion?)
    with_due = completions.reject { |completion| completion.on_time?.nil? }
    Counts.new(
      done: completions.size,
      done_on_time: with_due.count(&:on_time?),
      done_with_due_date: with_due.size,
      skipped: list.count(&:skip?),
      snoozed: list.count(&:snooze?)
    )
  end
end
