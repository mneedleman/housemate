# Outstanding features

Features that have been planned but not built yet. Remove an entry once it ships.

- **User time zone updates.** A user's time zone (used to send reminders at their chosen hour) is set
  from their browser only the first time, while it's blank. After that it changes only when they
  click "Use <time zone>" in Notifications settings, so it can go stale if they move or travel.
  Currently all users are in PST. So set those users timezones.
- **Private timeline items.** Every task is shared with the whole household: anyone in it can see,
  edit, complete or delete it. Add privde timeline items for a household so that a user can add an item for just themself.
- **Mute a household's reminders.** Let a user choose which households they get reminders and overdue
  notices for: a list of households in Notifications settings, plus a mute toggle on each household's
  row on the Households page.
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
- **Completion history and stats.** Nothing records who completed a task or when; completing it
  only overwrites `last_completed_at`. Write a `timeline_item_instances` row on each completion
  (the table and model exist but are unused) with who did it, and delete that row when a completion
  is undone. Then show a task's recent history in its details, and per-person stats for a household
  (how many tasks each person has done, how often each task is done on time) so housemates can see
  the work is shared fairly.
- **Assignee rotation.** A task can be assigned to only one fixed person. Add an optional rotation
  (an ordered list of members) so completing the task passes it to the next person. When someone
  leaves the household, take them out of the rotation. Put the setting in the task's menu or behind
  the "Assigned to" field rather than as more fields on the create/edit form.
- **Snooze a task.** Push a task's due date back (e.g. a day, or to the weekend) without marking it
  done, so the next due date still counts from the last time it was actually done. Snoozing changes
  `next_due_at`, so reminders follow the new date automatically (`task_reminders` is keyed by due
  date). Make it a quick action on the task (menu or swipe), not a form field. Consider also "skip
  this time", which moves the task to the following interval and records it as skipped
  (`timeline_item_instances.skipped_at` already exists).
- **One-off tasks.** Every task has to repeat: the form requires a frequency, although the API
  doesn't. Allow tasks without a frequency that disappear from the timeline once they're done
  (keep them in the history), instead of staying around as "No repeat set". This could be a
  "Doesn't repeat" option in the frequency field, so the form doesn't gain a field.
- **Offline editing.** The installed app opens offline, but nothing can be changed without a
  connection. Keep the Apollo cache between sessions and queue changes made offline (complete,
  undo, add or edit a task or leftover), then send them once the device is back online. Work out
  what happens on conflicts first: two people completing the same task offline (the second
  completion should be dropped, as `undo_complete!` already does when someone else has completed it
  since), and edits to a task someone else has edited or deleted in the meantime. Show which
  changes haven't been sent yet.
