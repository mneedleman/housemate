module Suggestions
  # What happened to one task over the last WINDOW: its completions, skips and snoozes, and what
  # they add up to. Times of day and weekdays are in the task's own time zone.
  class Stats
    attr_reader :item, :instances, :completions, :skips, :snoozes

    def initialize(item, instances)
      @item = item
      @instances = instances
      @completions = instances.select(&:completion?)
      @skips = instances.select(&:skip?)
      @snoozes = instances.select(&:snooze?)
    end

    def actions = instances.size

    def put_offs = skips.size + snoozes.size

    def put_off_share = share(put_offs, actions)

    def snooze_share = share(snoozes.size, actions)

    # Days between one completion and the next
    def gaps_days
      completions.map(&:completed_at).sort.each_cons(2).map { |earlier, later| (later - earlier) / 1.day }
    end

    def median_gap_days = Suggestions.median(gaps_days)

    # Completions at least `by` after the due date they were done for
    def late_count(by) = completions.count { |completion| (late = completion.lateness) && late >= by }

    def late_share(by) = share(late_count(by), completions.size)

    # Times it went wrong: done a day or more late, skipped or snoozed
    def troubles = late_count(1.day) + put_offs

    def weekdays = completions.map { |completion| local(completion.completed_at).wday }

    def seconds_of_day = completions.map { |completion| local(completion.completed_at).seconds_since_midnight }

    # How many times each person did it ({ user_id => count })
    def completions_by = completions.map(&:user_id).tally

    # Whoever did the most to it, of any kind (the lowest id on a tie, so it's always the same person)
    def main_actor_id
      instances.filter_map(&:user_id).tally.max_by { |id, count| [ count, -id ] }&.first
    end

    private

    def local(time) = time.in_time_zone(item.zone)

    def share(part, whole) = whole.zero? ? 0.0 : part.fdiv(whole)
  end
end
