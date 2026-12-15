module Suggestions
  # How a suggestion reads: a question (title), what it's based on (detail), the button that
  # applies it (action), and what to say once it's applied
  class Text
    attr_reader :suggestion

    delegate :kind, :evidence, :change, to: :suggestion

    def initialize(suggestion)
      @suggestion = suggestion
    end

    def title = parts[:title]

    def detail = parts[:detail]

    def action = parts[:action]

    def applied = parts[:applied]

    private

    # Each kind's wording is the private method of the same name
    def parts = @parts ||= send(kind)

    # The task, in quotes, as it's called now (as it was if it's been deleted since)
    def task = "“#{suggestion.timeline_item&.title}”"

    def task_change = change.fetch("task", {})

    def repeat
      schedule = task_change["schedule"] || {}
      Interval.label(schedule["every"], schedule["unit"])
    end

    def days(list) = list.map { |day| Date::DAYNAMES[day].pluralize }.to_sentence

    def day(day) = Date::DAYNAMES[day]

    # 17 → "5pm", "18:30" → "6:30pm"
    def clock(hour, minute = 0)
      suffix = hour < 12 ? "am" : "pm"
      shown = hour % 12 == 0 ? 12 : hour % 12
      minute.zero? ? "#{shown}#{suffix}" : format("%d:%02d%s", shown, minute, suffix)
    end

    def due_time(value) = clock(*value.split(":").map(&:to_i))

    def times(count, of) = "#{count} of the last #{of} times"

    def tasks(count) = "#{count} #{'task'.pluralize(count)}"

    # Offered on the spot, it says so; otherwise, what the weekly look found
    def put_off_detail
      if (in_a_row = evidence["in_a_row"])
        "That's #{in_a_row} times in a row it's been put off."
      else
        "It's been snoozed or skipped #{times(evidence['put_off'], evidence['actions'])}."
      end
    end

    def repeat_less_often
      { title: "Repeat #{task} #{repeat}?", detail: "#{put_off_detail} Repeating it less often may fit better.",
        action: "Repeat #{repeat}", applied: "#{task} now repeats #{repeat}" }
    end

    def match_how_often_done
      { title: "Repeat #{task} #{repeat}?",
        detail: "It usually gets done about every #{evidence['typical_days']} days, " \
          "and it's been late #{times(evidence['late'], evidence['completions'])}.",
        action: "Repeat #{repeat}", applied: "#{task} now repeats #{repeat}" }
    end

    def repeat_more_often
      { title: "Repeat #{task} #{repeat}?",
        detail: "It's usually done early, about every #{evidence['typical_days']} days.",
        action: "Repeat #{repeat}", applied: "#{task} now repeats #{repeat}" }
    end

    def stop_repeating
      { title: "Stop repeating #{task}?",
        detail: "It's been put off #{evidence['put_off']} times recently and not done. " \
          "As a one-off it stays on your timeline, to do once when you get to it.",
        action: "Make it a one-off", applied: "#{task} won't repeat anymore" }
    end

    def move_to_day
      { title: "Move #{task} to #{days([ evidence['day'] ])}?",
        detail: "It's usually done on a #{day(evidence['day'])}: #{times(evidence['times'], evidence['completions'])}.",
        action: "Move to #{days([ evidence['day'] ])}", applied: "#{task} is now due on #{days([ evidence['day'] ])}" }
    end

    def drop_days
      dropped = days(evidence["days"])
      { title: "Stop doing #{task} on #{dropped}?",
        detail: "It hasn't been done on #{dropped} recently, only snoozed or skipped.",
        action: "Drop #{dropped}", applied: "#{task} is no longer due on #{dropped}" }
    end

    def move_due_time
      time = due_time(task_change["due_time"])
      { title: "Make #{task} due by #{time}?",
        detail: "It's been done after its due time, the same day, #{times(evidence['late'], evidence['completions'])}.",
        action: "Due by #{time}", applied: "#{task} is now due by #{time}" }
    end

    def remove_due_time
      { title: "Take the due time off #{task}?",
        detail: "It's usually snoozed to the next day. Without a due time, it's due any time on the day.",
        action: "Remove due time", applied: "#{task} no longer has a due time" }
    end

    def undate_one_off
      { title: "Take the date off #{task}?",
        detail: "It's been overdue for #{evidence['days_overdue']} days. Without a date, it stays on your timeline under Not scheduled.",
        action: "Remove the date", applied: "#{task} no longer has a due date" }
    end

    def turn_on_reminders
      { title: "Get reminders on this device?",
        detail: "#{tasks(evidence['late_tasks'])} of yours went overdue recently. Reminders and overdue notices " \
          "can show on this device's lock screen.",
        action: "Turn on reminders", applied: "Reminders are on for this device" }
    end

    def unmute_household
      name = suggestion.household.name
      { title: "Turn reminders back on for #{name}?",
        detail: "#{tasks(evidence['late_tasks'])} of yours there went overdue recently while its reminders were muted.",
        action: "Turn reminders on", applied: "Reminders are back on for #{name}" }
    end

    def overdue_notices_on
      { title: "Turn overdue notices back on?",
        detail: "#{tasks(evidence['late_tasks'])} of yours went more than 5 days overdue recently.",
        action: "Turn them on", applied: "Overdue notices are back on" }
    end

    def reminder_hour
      hour = change.dig("user", "notification_hour")
      { title: "Get reminders at #{clock(hour)}?",
        detail: "You usually get things done around #{clock(evidence['usual_hour'])}, " \
          "but reminders come at #{clock(suggestion.previous.dig('user', 'notification_hour'))}.",
        action: "Remind me at #{clock(hour)}", applied: "Reminders now come at #{clock(hour)}" }
    end

    def hand_over
      name = evidence["name"]
      { title: "Assign #{task} to #{name}?",
        detail: "#{name} has done it #{times(evidence['times'], evidence['completions'])}.",
        action: "Assign to #{name}", applied: "#{task} is now assigned to #{name}" }
    end

    def share_turns
      name = evidence["name"]
      { title: "Take turns at #{task} with #{name}?",
        detail: "It's assigned to #{name}, but you've done it #{times(evidence['times'], evidence['completions'])}.",
        action: "Take turns", applied: "You and #{name} now take turns at #{task}" }
    end

    def claim_unassigned
      { title: "Assign #{task} to you?",
        detail: "Nobody's assigned to it and it often goes overdue. You've done it #{times(evidence['times'], evidence['completions'])}.",
        action: "Assign to me", applied: "#{task} is now assigned to you" }
    end

    def take_turns_instead
      { title: "Take turns at #{task}?",
        detail: "It's shared between #{evidence['people']} people and often goes overdue. " \
          "Taking turns makes it one person's each time.",
        action: "Take turns", applied: "#{task} now takes turns" }
    end

    def spread_out
      { title: "Move #{task} to #{days([ evidence['to'] ])}?",
        detail: "#{evidence['tasks_that_day']} of your weekly tasks fall on #{days([ evidence['day'] ])}, " \
          "and they often get put off. #{day(evidence['to'])} is quieter.",
        action: "Move to #{days([ evidence['to'] ])}", applied: "#{task} is now due on #{days([ evidence['to'] ])}" }
    end

    def catch_up
      count = evidence["tasks"]
      intro = evidence["away_days"] ? "Welcome back. While you were away, #{tasks(count)} went overdue." : "#{tasks(count)} are overdue."
      { title: "Skip #{tasks(count)} and start fresh?",
        detail: "#{intro} Skipping moves each on to its next due date. Nothing's marked done.",
        action: "Skip them", applied: "Skipped #{tasks(change.fetch('skipped', change['skip']).size)}" }
    end
  end
end
