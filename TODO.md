# Outstanding features

Features that have been planned but not built yet. Remove an entry once it ships.

<!-- - **Email reminders.** Email as a second channel for reminders, for people who can't or won't use
  push (e.g. iPhone users who haven't added the app to their home screen). Email reputation matters
  more than reach, so it doesn't ship until all of these are in place:
  - Opt-in only, and only for verified addresses (`email_verified_at`).
  - Send from a subdomain (e.g. `notify.nobutler.com`) with its own SES configuration set, so a
    reputation problem with reminders can't block password resets or invitations.
  - SES bounce and complaint events go through SNS to an endpoint that turns email reminders off for
    that address immediately. Use SES's account-level suppression list as well.
  - One-click unsubscribe: `List-Unsubscribe` and `List-Unsubscribe-Post` headers (RFC 8058) with
    a signed token, plus a visible unsubscribe link in each email.
  - No open or click tracking (no pixels, no rewritten links).
  - Stop emailing anyone who hasn't opened the app in 14 days; start again when they come back.
  - At most one email a day per person, combining that day's reminders, and never a push and an
    email for the same reminder.
  - Before launch, update the SES use-case description (it currently says invitations only). Watch
    the complaint rate and keep it below 0.1%. -->
- **The remaining suggestion patterns.** Suggestions are on in production; watch
  `deploy/prod.sh report` and adjust thresholds in `Suggestions` and the rules if a kind fires too
  often or never. Holiday pause is built, so "Pause it while you're away" and "Next time, pause
  while you're away" can be now. Patterns that still need other features first: snooze reasons, flexible due dates, effort weighting and a heads-up the day before. Templates now exist
  (`TaskTemplates`), so "only 1 or 2 tasks after the first week → add common ones" could be built.
- **Offline editing.** The installed app opens offline, but nothing can be changed without a
  connection. Keep the Apollo cache between sessions and queue changes made offline (complete,
  undo, add or edit a task or leftover), then send them once the device is back online. Work out
  what happens on conflicts first: two people completing the same task offline (the second
  completion should be dropped, as `undo_complete!` already does when someone else has completed it
  since), and edits to a task someone else has edited or deleted in the meantime. Show which
  changes haven't been sent yet.

# Under consideration

Ideas that haven't been planned yet. Move an entry up to Outstanding features once it's decided on.

- **Splitting costs.** Record shared expenses and who owes whom.
- **Effort weighting, points and gamification.** Weight tasks by effort so a bathroom clean counts
  for more than watering a plant, with points or other rewards for doing them. Tasks can already
  carry points, but only kids earn them (toward their allowance); this would extend effort and
  rewards to the grown-ups, and to fairness in stats.
- **Calendar sync.** Show tasks' due dates in people's calendars, e.g. an iCal feed or Google Calendar.
- **Pausing a single task.** Pause one repeating task until a date, or until it's resumed, for
  seasonal jobs such as watering the garden or clearing gutters. While paused it isn't due, sends no
  reminders, and isn't counted as skipped in stats or suggestions; resuming schedules it from that
  day. Could share its data and rules with holiday pause (`Pause`, `PausedDueDate`).
- **Housesitting.** Like the pet sitter's care sheet from "Going away", for someone looking after
  the house: plants, mail, bins, alarms, where things are. Pick the tasks they'll cover while
  you're away, and share a read-only link that shows those tasks and what's due during the trip.
  Pairs with holiday pause: the tasks the sitter covers carry on, and the rest are paused.
- **Shopping list extras.** Private items, several lists (e.g. one per store), categories for
  sorting in the shop, and telling housemates someone's at the store. Build these if people use
  the list.
- **Rooms.** Group tasks by room or area.
- **Pet care.** Keep track of the household's pets: feeding, walks, medication and vet visits.
- **A lock on the kid's screen.** A kid's own screen ("Open Sam's tasks") runs on a parent's
  phone, and its Done button goes straight back to the parent's app, where a kid could approve
  their own tasks or pay themselves out. A parent's PIN (or a press-and-hold) to leave it would keep
  them in. On the phone app, swiping back and Android's back button are already blocked there.
  Decide whether the PIN is per parent or per household, how it's reset if forgotten, and whether
  it also guards approving and paying out.
- **Disaster prep.** Help a household get and stay ready for emergencies: an emergency kit and
  supplies to keep stocked and replace before they expire, and a shared plan for what to do.

# Open questions

- **Who gets the credit when a grown-up marks a kid's task done?** If a kid has said they've done
  a task, a grown-up marking it done approves that, and the kid gets the credit and its points. But
  if the kid hasn't, the grown-up who ticks it off gets the credit, since the app can't tell
  whether the grown-up did it themselves. A parent ticking things off on a kid's behalf (a younger
  kid without the app, say) leaves them without points. Decide whether marking done a task that's
  only a kid's should ask "Did Sam do it?", credit the kid by default, or stay as it is.
- **Should snoozing an overdue task notify anyone?** Snoozing a task someone's late on quietly
  moves its due date, and its assignee isn't told. Decide whether the assignee (or the household)
  should get a notification when someone else snoozes an overdue task.
- **Should the next person be notified when it's their turn?** Completing a rotating task
  passes it to the next person (`Rotation#advance!`), but nobody tells them: they only find out by
  seeing it assigned to them. Decide whether they should get a notification (and a push) when the
  task passes to them, and whether that should wait until it's close to due rather than going out
  the moment someone else finishes it.
- **Should one-off tasks have opt-in reminders?** One-offs get no reminders or overdue notices
  (`TaskReminder.send_due_to!` leaves them out), since many are "some time" jobs where a nag would
  be noise. But some have a real deadline. Decide whether to offer a reminder you turn on per
  task (e.g. "Remind me the day before" in the form, shown only once it has a due date), what it
  sends (a heads-up before, overdue notices, or both), and who gets it (assignees, or whoever
  turned it on).
- **Should assignments be reworked so several assignees and taking turns work together?** A task
  can have several assignees, or take turns, but not both: while it rotates, it's one person's at a
  time (`TimelineItem#assignee_in_rotation`). Explore whether households want turns between groups
  (e.g. two people share the bins each week, a different pair the next), and what that would mean
  for the data: a rotation of groups rather than of user ids, and possibly a join table instead of
  the `assignee_ids` array, which has no foreign keys, so leaving a household and deleting an
  account have to take people out in code (`Household#release_tasks`, `User`). Also decide whether
  completing a shared task should mean everyone's done or just whoever ticked it. Completion
  history and stats now count it for whoever ticked it.
- **Should the app's accent color match the new logo?** The logo is black on a bright teal
  (`#38d4bf`), but the app's accent is still the darker teal from the old house logo (`#0f766e`
  light, `#2dd4bf` dark, in `client/src/index.css` and `mobile/src/lib/theme.ts`), and so is the
  Android notification color in `mobile/app.json`. The logo keeps its own colors in both themes.
  Decide whether to move the accent toward the logo's teal (checking contrast for text and
  buttons, since `#38d4bf` is too light for white text), or keep the two separate.
