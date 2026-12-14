# Outstanding features

Features that have been planned but not built yet. Remove an entry once it ships.

- **Reminders opt-in prompt.** Once someone has about three tasks, show a dismissible card on the
  timeline ("Get a heads-up for what's due?") that turns on push notifications in one tap. Once
  dismissed, never show it again. Most people won't go looking in settings.
- **"Don't remind me about this" per task.** Only if users ask for it. Put it in the task's existing
  menu, not the create/edit form, which is already a full screen tall on mobile.
<!-- - **Email reminders.** Email as a second channel for reminders, for people who can't or won't use
  push (e.g. iPhone users who haven't added the app to their home screen). Email reputation matters
  more than reach, so it doesn't ship until all of these are in place:
  - Opt-in only, and only for verified addresses (`email_verified_at`).
  - Send from a subdomain (e.g. `notify.housemate.info`) with its own SES configuration set, so a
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
- **Completion history and stats.** Each completion, skip and snooze is now recorded in
  `timeline_item_instances`, with who did it and who it was assigned to (suggestions use it). Show a
  task's recent history in its details, and per-person stats for a household (how many tasks each
  person has done, how often each task is done on time) so housemates can see the work is shared
  fairly.
- **Turn suggestions on in production.** They run in shadow mode (`SUGGESTIONS=shadow`) until the
  rules have been checked against real households: watch `deploy/prod.sh report` for a few weeks,
  adjust thresholds in `Suggestions` and the rules, then set `SUGGESTIONS=on`. Remaining patterns
  from the spike that need other features first: holiday pause, snooze reasons, flexible due dates,
  effort weighting, templates and a heads-up the day before.
- **Offline editing.** The installed app opens offline, but nothing can be changed without a
  connection. Keep the Apollo cache between sessions and queue changes made offline (complete,
  undo, add or edit a task or leftover), then send them once the device is back online. Work out
  what happens on conflicts first: two people completing the same task offline (the second
  completion should be dropped, as `undo_complete!` already does when someone else has completed it
  since), and edits to a task someone else has edited or deleted in the meantime. Show which
  changes haven't been sent yet.

# Under consideration

Ideas that haven't been planned yet. Move an entry up to Outstanding features once it's decided on.

- **Shopping list.** A shared list for the household.
- **Splitting costs.** Record shared expenses and who owes whom.
- **Effort weighting, points and gamification.** Weight tasks by effort so a bathroom clean counts
  for more than watering a plant, with points or other rewards for doing them.
- **Calendar sync.** Show tasks' due dates in people's calendars, e.g. an iCal feed or Google Calendar.
- **Holiday pause.** Pause tasks (for the household or one person) while away, so they don't pile
  up as overdue. See project-spikes.md, "Holiday pause".
- **Pausing a single task.** Pause one repeating task until a date, or until it's resumed, for
  seasonal jobs such as watering the garden or clearing gutters. While paused it isn't due, sends no
  reminders, and isn't counted as skipped in stats or suggestions; resuming schedules it from that
  day. Could share its data and rules with holiday pause.
- **Housesitting.** Like the pet sitter's care sheet from "Going away", for someone looking after
  the house: plants, mail, bins, alarms, where things are. Pick the tasks they'll cover while
  you're away, and share a read-only link that shows those tasks and what's due during the trip.
  Pairs with holiday pause: the tasks the sitter covers carry on, and the rest are paused.
- **Checklists inside a task.** Steps within a task, e.g. "Deep clean the kitchen" broken into its parts.
- **Link the shopping list to leftovers.** For example, add something to the shopping list once a
  leftover is used up.
- **Rooms.** Group tasks by room or area.
- **Templates.** Ready-made tasks for the things most households need to do, such as vacuuming,
  cleaning the bathroom, changing bed sheets and replacing household filters (HVAC, water,
  extractor hood), each with a sensible repeat already filled in. Pick from them when adding a
  task, or choose a few at once when setting up a new household, so it doesn't start from an
  empty timeline.
- **One-off completion history, with "Make recurring".** Done one-offs leave the timeline and
  can only be brought back with the undo right after. Keep a list of them (the rows stay, done =
  a last-done date and no next due date), and offer "Make recurring" on each, for a job that
  turns out to need doing again: it picks a repeat and puts the task back on the timeline,
  scheduled from when it was done. Could share a screen with the per-task completion history.
- **Pet care.** Keep track of the household's pets: feeding, walks, medication and vet visits.
- **Child care.** Like the Pets page, for the household's kids: routines (meals, naps, bedtime),
  allergies and medications, doctor and emergency contacts, school and pickup details, and house
  rules. A babysitter gets a read-only care sheet link for the evening or trip, as pet sitters do
  now. Needs more care with privacy than pets: what a sitter's link shows, and for how long.
- **Disaster prep.** Help a household get and stay ready for emergencies: an emergency kit and
  supplies to keep stocked and replace before they expire, and a shared plan for what to do.

# Open questions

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
  completing a shared task should mean everyone's done or just whoever ticked it, once completion
  history exists.
