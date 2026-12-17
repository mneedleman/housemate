module Suggestions
  # Finds and offers suggestions. Run weekly (lib/tasks/suggestions.rake): each person gets at most
  # one new suggestion, the best-scoring one they haven't turned down or been offered recently.
  module Generator
    RULES = [
      ScheduleRules::RepeatLessOften,
      ScheduleRules::MatchHowOftenDone,
      ScheduleRules::RepeatMoreOften,
      ScheduleRules::StopRepeating,
      ScheduleRules::MoveToDay,
      ScheduleRules::DropDays,
      ScheduleRules::MoveDueTime,
      ScheduleRules::RemoveDueTime,
      ScheduleRules::UndateOneOff,
      ReminderRules::TurnOnReminders,
      ReminderRules::UnmuteHousehold,
      ReminderRules::OverdueNoticesOn,
      ReminderRules::ReminderHour,
      SharingRules::HandOver,
      SharingRules::ShareTurns,
      SharingRules::ClaimUnassigned,
      SharingRules::TakeTurnsInstead,
      LoadRules::SpreadOut,
      LoadRules::CatchUp
    ].freeze

    module_function

    def kinds = RULES.map(&:kind)

    def rule(kind) = RULES.find { |candidate| candidate.kind == kind }

    # The weekly run: takes back suggestions that no longer apply, offers new ones (holding some
    # back), and measures the ones applied or held back a while ago. Returns what it did, for the log. A failure for one person (or
    # one suggestion) is reported and passed over, so everyone else still gets theirs.
    def run!(now: Time.current)
      return { expired: 0, offered: 0, held_back: 0, measured: 0 } unless Suggestions.running?

      expired = expire_stale!(now:)
      made = people(now:).filter_map { |user| Suggestions.safely(user_id: user.id) { offer_to!(user, now:) } }
      held_back = made.count { |suggestion| suggestion.status == "held_back" }
      { expired:, offered: made.size - held_back, held_back:, measured: Outcomes.record!(now:) }
    end

    # Everyone in a household who can be offered one
    def people(now:)
      User.adults.where(id: HouseholdMembership.select(:user_id), suggestions_enabled: true)
        .where(created_at: ..now - NEW_USER_GRACE).find_each
    end

    # Offers them the best suggestion there is, unless they've had one this week, and returns it
    # (nil if there's none). Someone who's been away (and has a pile of overdue tasks) also gets a
    # push notification about it.
    def offer_to!(user, now: Time.current)
      return if !Suggestions.for?(user, now:) || Suggestions.recently_suggested?(user, now:)

      context = Context.new(user, now:)
      best = RULES.flat_map { |rule| rule.call(context) }.reject { |candidate| context.suppressed?(candidate) }
        .max_by(&:score)
      return unless best && (suggestion = offer!(context, best))

      notify(suggestion, push: suggestion.evidence.key?("away_days"))
      suggestion
    end

    # Coming back after being away: offers a fresh start straight away, if there's a pile of
    # overdue tasks. last_seen_at is when they were last here before this visit.
    #
    # Deliberately not held to one a week (recently_suggested?): that limit is there so people
    # aren't nagged, and someone back to a pile of overdue tasks is who a fresh start helps most,
    # while they're here to see it. It can't double up: if the weekly run already offered them one
    # while they were away, the unique index makes offer! return nil.
    def welcome_back!(user, last_seen_at:, now: Time.current)
      return unless Suggestions.for?(user, now:)
      # They paused while they were away, so there's nothing to catch up on
      return if Pause.covered_absence?(user, from: last_seen_at, to: now)

      context = Context.new(user, now:, last_seen_at:)
      candidate = LoadRules::CatchUp.call(context).find { |found| !context.suppressed?(found) }
      candidate && offer!(context, candidate)
    end

    # Saves it, with how things are now. Nil if the same one is already pending. Every route to a
    # new suggestion (weekly, on the spot, coming back) comes through here, so each can be held
    # back: saved as held_back, it's never shown, and still counts as their suggestion for the week.
    def offer!(context, candidate)
      Suggestion.create!(
        user: context.user, household: candidate.household, timeline_item: candidate.item,
        kind: candidate.kind, change: candidate.change, evidence: candidate.evidence, score: candidate.score,
        previous: Change.snapshot(user: context.user, household: candidate.household, item: candidate.item,
          change: candidate.change),
        features: context.features(candidate),
        status: Suggestions.hold_back? ? "held_back" : "pending"
      )
    rescue ActiveRecord::RecordNotUnique
      nil
    end

    # In the bell, while it's pending (and on their devices too, if push). Nobody's told in shadow mode.
    def notify(suggestion, push: false)
      Notification.suggestion!(suggestion, push:) if Suggestions.shown? && suggestion.pending?
    end

    # Takes back pending suggestions that have waited too long or no longer apply
    def expire_stale!(now: Time.current)
      Suggestion.pending.includes(:user, :household).find_each.count do |suggestion|
        Suggestions.safely(suggestion_id: suggestion.id) do
          next false if suggestion.applicable?(now:)

          suggestion.expire!
          true
        end
      end
    end
  end
end
