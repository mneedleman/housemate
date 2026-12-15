# Project spikes

Investigations into larger pieces of work: how each would be built, what it would take, and what to
decide first. Nothing here is scheduled. Once something is decided on, add it to
[TODO.md](TODO.md); once it ships, add it to [CHANGELOG.md](CHANGELOG.md).

## Offline editing

*Written 2026-12-11.*

### Where things stand

- The service worker caches the app's pages and assets, so the app opens without a connection, but
  it has no data: every query and mutation needs the network.
- The Apollo cache (`InMemoryCache` in `client/src/main.tsx`) lives only in memory, so it's empty
  after every reload.
- Most screens update after a change by refetching (`refetchQueries`, in 15 files) rather than
  updating the cache themselves. Refetching can't work offline.
- On the server, `TimelineItem#complete!` uses the time the request arrives, so the schedule is
  worked out from when a completion reaches the server, not from when the task was done.

The plan comes in three phases. Each can ship on its own.

### Phase 1: Read offline

The smallest phase, and the one that fixes the most visible gap: an empty app when there's no
signal.

- **Keep the Apollo cache between visits.** Save it to IndexedDB and restore it before the first
  render, so the timeline, leftovers and households show their last-known state.
  `apollo3-cache-persist` is the usual tool; confirm it supports Apollo Client 4 first. If it
  doesn't, a small save and restore of `cache.extract()` is enough.
- **Keep it per user, and clear it on logout and account deletion.** It holds housemates' names and
  tasks, so it mustn't outlive the session on a shared device.
- **Show an offline banner**, such as "You're offline. Showing what was here when you last
  connected." Detect being offline from the browser's `online` and `offline` events together with
  failed requests: `navigator.onLine` alone is unreliable.

Rough size: about a day.

### Phase 2: Queue the common actions

Only the actions that are hard to get wrong work offline: **completing a task, undoing a
completion, snoozing, and adding, editing or deleting a leftover.** Everything else stays
online-only: households, invitations, account settings, and creating or editing tasks.

#### Client

- **An outbox.** An Apollo link catches the supported mutations when there's no connection. It
  stores each one in IndexedDB (operation, variables, an idempotency key and when it was made) and
  returns an optimistic result, so the screen updates straight away.
- **Replay the outbox in order** when the connection comes back: on the `online` event, when the
  live-updates cable reconnects, and when the app comes back on screen. Don't rely on the
  browser's Background Sync, which Safari doesn't support.
- **Optimistic cache updates for each supported mutation.** This is most of the client work, since
  today the screens refetch instead.
- **Show what's waiting:** a "Waiting to sync" mark on pending items, and a short list of anything
  the server refused when it was replayed.
- **The login token:** if it expires while changes are queued, keep the queue, ask the person to
  log in, and replay only if the same user logs back in. Logging out with changes still queued
  warns first.

#### Server

These are worth doing even without offline mode.

1. **Idempotency keys.** If a completion reaches the server but the response is lost, the replay
   would complete the task twice and push its schedule out a second cycle. Store each key with its
   result, and answer repeats from that.
2. **Record when the task was actually done.** Add an optional `completedAt` argument to
   `completeTimelineItem`, so a task done offline on Monday and synced on Wednesday is scheduled
   from Monday. Accept only times in the past, and no more than a few days back.
3. **Notice when someone else got there first.** This is the most likely conflict: housemates
   completing the same task while you're offline. The client sends the due date it saw; if the task
   has moved on since, the server answers "already done by Sam" instead of completing it again.
   `undo_complete!` already makes a similar check (`TimelineItem::CompletedSince`).
4. **Snooze and delete** keep the latest change. Neither does any damage if it's applied after
   someone else's action.

### Phase 3: Create and edit offline

Only if people ask for it.

- **Edits:** add `lock_version` (Rails optimistic locking) to tasks and leftovers and send it with
  each edit. If someone else changed the item first, the server refuses, and the app offers "Keep
  mine" or "Keep theirs" field by field. This is where most of the remaining complexity is.
- **Creating items:** the client makes temporary IDs, and later actions queued against the new
  item have to be pointed at its real ID once it exists. The simplest version lets the client
  generate a UUID that the server accepts as the record's ID.
- **Rotations and assignments** make offline edits harder to merge. Keep schedule and assignment
  changes online-only, even in this phase.

### Testing

- **Request specs:** a replayed idempotency key, a stale completion someone else already made,
  the limits on `completedAt`, and lock conflicts.
- **A browser test** (Playwright, or puppeteer-core driving Chrome): go offline, complete a task,
  reload, come back online, and check the server recorded exactly one completion.
- **Sentry:** report sync failures, so problems in the field show up.

### Recommendation

Build Phase 1 first. Phase 2 covers what people actually do with poor signal: ticking off chores
and logging leftovers. Its server changes (1 to 3) are useful on their own. Hold off on Phase 3
until there's demand for it.

### Open questions

- How far back may `completedAt` go? A few days covers a weekend away without letting old
  completions reschedule a task.
- Should a refused offline change notify the person later (push), or only show in the app?
- Does `apollo3-cache-persist` support Apollo Client 4, or is a hand-written persistence layer
  needed?

## Suggestions for people who are struggling

*Written 2026-12-13. Built the same day: steps 1 to 3 of the phase 1 build order, with outcomes and
reporting from step 4, and the catch-up (bulk skip) as a suggestion. In production it starts in
shadow mode. See CHANGELOG.md and TODO.md. Phase 2, at the end of this section, covers what's next.*

Look at how each person gets on with their tasks every week: what they finish, what they snooze or
skip, and how late things are done. When something isn't working, offer a specific change they can
make with one tap: a different repeat, day, due time, reminder hour or assignee. The aim is to fix
the setup, not to push the person harder. Someone whose schedule doesn't fit their life usually
stops opening the app rather than trying harder.

### Where things stand

Most of what this needs isn't recorded yet:

- **Completions overwrite `last_completed_at`.** There's no history and no record of who did each
  task. `timeline_item_instances` exists, but only skipping writes to it (`TimelineItem#skip!`).
- **Snoozes aren't recorded at all.** `TimelineItem#snooze!` only moves `next_due_at`, so there's
  no way to tell how often anyone snoozes.
- **Overdue history is partial.** `task_reminders` rows with an `overdue_1` or `overdue_5` stage
  show that a task went 1 or 5 days overdue. They only exist for people who get reminders and
  haven't muted the household or turned overdue notices off, so they can't be used for everyone.
- **Nothing records when someone uses the app**, so "hasn't opened it in two weeks" can't be seen.
- **Settings that suggestions would change already exist:** `frequency_value` and `frequency_unit`,
  `repeat_days`, `due_time`, `assignee_ids`, rotations, `notification_hour`,
  `notify_overdue_1_day`, `notify_overdue_5_days`, `reminders_muted` and push subscriptions.

### Patterns and suggestions

Every pattern needs enough history to be trusted: at least 4 due dates of the task, looking back
over the last 8 weeks or 6 due dates, whichever is longer. Nobody gets suggestions in their first 3
weeks. "Needs" marks a suggestion that depends on a feature that doesn't exist yet (see Features
that help, below).

#### The schedule doesn't fit the task

| Seen | Suggest | Changes |
|---|---|---|
| Snoozed at least half the times it's been due | "You usually put this off. Repeat every 10 days instead of every week?", using the typical gap between completions | `frequency_value`, `frequency_unit` |
| Skipped 3 or more times in a row | Repeat less often, or make it a one-off | `frequency_*` |
| Done late every time, by a similar amount | Match the repeat to how often it really gets done | `frequency_*` |
| Done early every time, well before it's due | Repeat more often | `frequency_*` |
| Only snoozed or skipped for 8 weeks, never done | "Still need this?" Make it a one-off, or move it to the recovery bin | `frequency_unit` (never), delete |
| Snoozed by the same amount each time, e.g. always 3 days | Move the schedule by that much | `next_due_at`, `repeat_days` |
| Done on the same weekday most weeks, not the one it's set for | Move it to that day | `repeat_days` |
| Set for several days a week, but only done on some of them | Drop the days it's never done | `repeat_days` |
| Done after its due time passed, most times, at a similar time | Move the due time to when it's done, or remove it | `due_time` |
| Has a due time and is snoozed to tomorrow most times | Remove the due time | `due_time` |
| Done most weeks but always a day or two after it's due | Give it a looser deadline (needs flexible due dates) | new |
| A one-off overdue for more than 2 weeks | Pick a new date, or remove the due date | `next_due_at` |
| A repeating task that's often skipped while someone's away | Pause it while you're away (needs holiday pause) | new |
| A task snoozed or skipped often while the person's other tasks get done | Break it into steps (needs checklists) | new |

#### Too much at once

| Seen | Suggest | Changes |
|---|---|---|
| Several tasks due on the same day, and that day's tasks are the ones snoozed | Spread them across the week: the app proposes new days | `repeat_days`, `next_due_at` |
| Most completions happen at the weekend | Move weekly tasks to Saturday or Sunday | `repeat_days` |
| Most completions happen on weekdays | Move weekend tasks to weekdays | `repeat_days` |
| 5 or more tasks overdue at once | Catch up: skip this round of the overdue ones in one go (needs bulk skip) | new |
| Everything overdue for a week or more, then lots done in a burst | Next time, pause while you're away (needs holiday pause) | new |
| Completion rate down by a third or more over the last 4 weeks compared with the 4 before | Lighten the load: the 3 tasks snoozed most, each with its own suggestion | as each task's |
| The number of due dates a week has grown and the completion rate has fallen | Repeat the least important tasks less often (needs effort weighting to choose which) | `frequency_*` |

#### Reminders

| Seen | Suggest | Changes |
|---|---|---|
| Tasks go overdue and there's no push subscription | Turn on reminders (the reminders opt-in prompt in TODO) | push subscription |
| Tasks go overdue in a household that's muted | Unmute that household | `reminders_muted` |
| Overdue notices are off and tasks go 5 or more days overdue | Turn overdue notices back on | `notify_overdue_*` |
| Reminders arrive at 9 but tasks are done in the evening | Move the reminder hour to an hour before tasks usually get done | `notification_hour` |
| Tasks usually get done soon after an overdue notice, but not before | Get a heads-up the day before (needs more reminder options) | new |
| Notifications go unread for weeks (`read_at` empty) | Turn on push, or get fewer reminders | push subscription, `notify_*` |
| Pushes are failing on every device the person has subscribed | Turn reminders on again on this device | push subscription |
| The device's time zone differs from the saved one and `time_zone_manual` is set | Check the time zone | `time_zone` |
| The same task gets reminders while it's always snoozed straight after | Stop reminding about this task ("Don't remind me about this" in TODO) | new |

#### Who does what

These are shown only to the person they're about, never to housemates. Nobody is told that someone
else is falling behind.

| Seen | Suggest | Changes |
|---|---|---|
| A task assigned to you is usually done by a housemate | Assign it to them, or take turns (shown to you) | `assignee_ids`, rotation |
| You often do a task assigned to someone else | Take turns on it, so it's shared (shown to you) | rotation |
| An unassigned task often goes overdue | Assign it to someone, or take turns | `assignee_ids`, rotation |
| A task with several assignees often goes overdue | Take turns, so it's clearly one person's each time | rotation |
| Your turns at a rotating task are late and others' aren't | Swap turns, or take yourself out of the rotation (shown to you) | rotation |
| You have far more tasks than anyone else in the household | Share some out: take turns on the ones you snooze most | rotation |
| A rotating task passes to you and goes overdue before you notice | Get told when it's your turn (needs the rotation notification in TODO) | new |

#### Getting started and coming back

| Seen | Suggest | Changes |
|---|---|---|
| Only 1 or 2 tasks after the first week | Add common ones (needs templates) | new |
| Tasks with no repeat and no due date that are never done | Give them a repeat or a date | `frequency_*`, `next_due_at` |
| Hasn't opened the app in 14 days and has overdue tasks | A single push: "3 tasks waiting. Skip this round and start fresh?" (needs `last_seen_at` and bulk skip) | new |
| Came back after 2 weeks or more away | Offer to skip everything that went overdue while they were away | new |

### Architecture

#### 1. Record what happens to each task

This is the most important change, and useful on its own: it's what TODO's "Completion history and
stats" needs too.

- **One `timeline_item_instances` row for each completion, skip and snooze.** Add:
  - `user_id`: who did it. Null when an account is deleted, like other references to deleted users.
  - `snoozed_at` and `snoozed_until`, alongside the existing `completed_at` and `skipped_at`.
  - `assignee_ids`: who it was assigned to at the time, since assignments change and patterns
    about whose task was late need the assignment as it was.
  - `scheduled_for` (exists): the due date at the time. Lateness is `completed_at - scheduled_for`.
- **Write the row in the same transaction as the change**, in `complete!`, `snooze!` and `skip!`.
  `skip!` already does this.
- **Undo deletes the row**, as `undo_skip!` does. That keeps the history true to what happened.
- **Indexes:** `(timeline_item_id, scheduled_for)` and `(user_id, created_at)`.
- **Record when someone uses the app:** `users.last_seen_at`, updated at most once an hour from the
  GraphQL controller so it isn't a write on every request.
- **Past data:** none can be rebuilt reliably. Suggestions start once there's about 4 weeks of
  history.

#### 2. Work out each person's patterns

- **A weekly rake task, `suggestions:generate`**, run by cron like `reminders:send`
  (`deploy/setup-server.sh`). It runs on the existing server; at today's size it's a few SQL
  queries per household. Why weekly rather than monthly, and suggestions made at the moment a task
  is snoozed or skipped, are covered in How often it runs, below.
- **`Suggestions::Stats`** works out per person and per task: due dates, completions, snoozes,
  skips, the typical gap between completions, typical lateness, the weekday and hour things get
  done, and the completion rate for this 4 weeks against the last.
- **One class per pattern** under `app/lib/suggestions/`. Each one takes the stats and returns
  zero or more suggestions, with the evidence behind them ("snoozed 5 of the last 6 times") and the
  exact change to make. Plain Ruby rules, tested on their own with recorded histories.
- **Ranking:** at most one new suggestion per person per week. Choose by how often the problem
  happens and how sure the rule is, and prefer reminder fixes to schedule changes.

#### 3. Store suggestions

A `suggestions` table:

| Column | |
|---|---|
| `user_id`, `household_id`, `timeline_item_id` (nullable) | Who it's for, and which task |
| `kind` | Which rule made it, e.g. `repeat_less_often` |
| `change` (jsonb) | What applying it does, e.g. `{"frequency_value": 10, "frequency_unit": "day"}` |
| `previous` (jsonb) | The values before applying it, for undo |
| `evidence` (jsonb) | The numbers shown to the person |
| `status` | `pending`, `applied`, `dismissed`, `expired` |
| `shown_at`, `acted_at`, `snoozed_until` | When it was seen, acted on or put off |
| `outcome` (jsonb) | Stats from 4 weeks after it was applied |

- A unique index on pending suggestions per `(user_id, kind, timeline_item_id)`, so the same one is
  never offered twice at once.
- **A dismissed suggestion of the same kind for the same task isn't offered again for 12 weeks.**
  Dismiss a kind three times and it stops for good.
- A pending suggestion expires after 2 weeks, or as soon as its task is edited, completed or
  deleted in a way that makes it stale.

#### 4. Apply and undo

- **GraphQL:** a `suggestions` field on the current user, and `applySuggestion`,
  `dismissSuggestion` and `undoSuggestion` mutations.
- **Applying goes through the existing model methods** (`update!`, `rotate_between!`, the user's
  settings), with the same household and permission checks as making the change by hand, so the
  rules for editing a task live in one place.
- **Refuse when the task has changed since** the suggestion was made (compare `updated_at`), like
  `undo_snooze!` does, and expire the suggestion.
- **Undo** puts back `previous`, with the same check.
- Household members see an applied change straight away through the existing live updates
  (`BroadcastsHouseholdChanges`).

#### 5. Show them

- **A card at the top of the timeline**, one at a time, with the evidence, "Apply", "Not now" and
  "Don't suggest this". Applying it shows a toast with undo.
- **A notification** of a new kind, `suggestion`, added to `Notification::KINDS`. A push only for
  the coming-back pattern, so suggestions don't add to the reminders people already get.
- **A setting** to turn suggestions off (`users.suggestions_enabled`), in Notifications settings.

#### 6. Check that it works

- **Shadow mode first:** generate suggestions and store them, but don't show them. Look at what it
  would have suggested for real households and adjust the thresholds before anyone sees one.
- **Outcomes:** 4 weeks after a suggestion is applied, store the task's stats again (completion
  rate, snoozes, lateness) in `outcome`. A rule whose suggestions don't help gets turned off.
- **Reporting:** add to `deploy/report.sql`: suggestions shown, applied, dismissed and undone by
  kind, and the outcome by kind.

#### How often it runs

The plan above runs the job weekly. Monthly was considered too. How often the job runs and how
much history it looks at are separate: either way, each check uses the last 8 weeks or 6 due dates,
so a monthly job is no more accurate.

**Running it monthly doesn't save much:**

- The job is a few SQL queries per household, so running monthly saves seconds of CPU.
- The only real saving is if an LLM writes the text (see Using an LLM): about a quarter of the
  cost, e.g. about $13 down to $3 a month for Opus at 1,000 users.
- The coming-back pattern doesn't depend on it, since it's checked when the person opens the app.

**What gets worse:**

- **Suggestions come too late.** A problem that starts just after a run isn't noticed for up to a
  month, so the person sees a suggestion 2 to 5 weeks after things started going wrong. People who
  are struggling tend to drift away within a few weeks, and keeping them is most of the feature's
  value.
- **Fewer chances to help.** With one new suggestion per run, someone with several problems gets
  one fixed a month. Showing several at once instead would feel like a report card.
- **Tuning is slower.** Shadow mode gets one set of results a month instead of four. Running the
  job by hand while tuning gets round this.
- **Gaps with nothing pending.** Pending suggestions expire after 2 weeks (see 3. Store
  suggestions), so the expiry would have to be stretched to a month.

**What gets better:**

- It lines up with the outcome check, which is made 4 weeks after a suggestion is applied.
- Monthly and quarterly tasks barely change from week to week, so checking them monthly loses
  nothing.
- It can feel less like nagging, if suggestions arrive as a short monthly review rather than
  whenever they're found.

**The options:**

1. **Weekly job, monthly rhythm for the person.** Keep finding problems weekly, but show at most
   one suggestion a month, or bundle them into a short "your month" summary (see Weekly summary in
   Features that help). Problems are still noticed early, and the best suggestion is fresh when
   it's shown.
2. **Weekly for daily and weekly tasks, monthly for the rest.** Pick how often to check by how often
   each task repeats. A little more complex, for a small gain.
3. **Suggest at the moment it happens, plus a monthly job.** On the third snooze or skip in a row
   of the same task, offer "Repeat less often?" in the snooze or skip confirmation, with the
   repeat worked out from the task's history. A monthly job covers the slower patterns: reminder
   timing, who does what, and a falling completion rate.

**Suggesting at the moment it happens.** Option 3 covers the most common pattern in the person's
own words: they've just said "not now" again. It works like this:

- `snooze!` and `skip!` already write a history row. After writing it, one indexed query on that
  task's last few rows decides whether to suggest anything. That adds about a millisecond, and
  nothing at all to tasks that aren't snoozed or skipped often.
- The `snoozeTimelineItem` and `skipTimelineItem` mutations return the suggestion as an optional
  field, and the toast that offers undo also offers "Repeat every 10 days instead?"
- It's stored in `suggestions` like any other, so the same apply, dismiss and undo, the same
  "don't suggest this again" rules and the same outcome check apply.
- It counts towards the person's limit, so the weekly or monthly job doesn't add a second
  suggestion that week.

**Recommendation:** run the job weekly and add suggestions at the moment it happens (option 3's
first part). If a monthly rhythm is wanted so people hear from the app less, do it as in option 1:
limit how often suggestions are shown, not how often the job runs. A monthly job only works well
with suggestions at the moment it happens covering the common case.

#### Privacy

- Suggestions are visible only to the person they're for. The GraphQL field resolves only for the
  current user.
- Evidence describes only the person's own actions. Suggestions about sharing work never name a
  housemate's lateness.
- Leaving a household deletes that household's pending suggestions for the person. Deleting an
  account deletes their suggestions and nulls their `user_id` on history.
- No household data leaves the server. Rules run locally (see Using an LLM, below).

#### Alternatives considered

The plan above keeps everything in the existing Postgres database and the Rails app. These are the
other ways it could be built, and why each isn't the place to start.

**What decides it:**

- **History has to be written in the same transaction as the change.** A completion that's saved
  without its history row, or the other way round, makes the stats wrong without any error. Undo
  has to delete both together too.
- **Everything runs on one 2 GB Lightsail server.** The production stack is Postgres, Rails and
  Caddy. Live updates use Postgres `LISTEN/NOTIFY` (`config/cable.yml`), so there's no Redis.
  Every new service takes memory, needs updates and can fail on its own.
- **Backups are one `pg_dump`** (`deploy/backup.sh`). Data anywhere else needs its own backup and
  restore, and has to be restored to the same point as the database.
- **Deleting an account or leaving a household** has to remove or anonymise the person's data
  everywhere it's kept.
- **The volume is small.** As a rough guide, 1,000 active people doing about 20 things a week is
  about a million rows a year. With indexes that's a few hundred MB, which Postgres handles easily
  on this server.

**A separate document database (MongoDB, DynamoDB, Firestore).** It fits each kind of event having
its own fields, and history that's only ever added to. But:

- It can't share a transaction with Postgres. Every completion, snooze and skip would be a write to
  two databases. Keeping them in step needs an outbox table in Postgres and a worker that copies
  rows across, with retries. That's more code than the feature itself.
- It's another service on a small server (MongoDB alone wants most of the free memory), or a
  managed one billed separately, with its own backups.
- Postgres already has what it would offer: `jsonb` holds fields that differ between event kinds
  (`suggestions.change` and `evidence` use it), and the stats are joins and grouping, which is what
  a relational database is good at.

**TimescaleDB** (a Postgres extension for time series). It would keep a single database. It adds
automatic partitioning by time and precomputed rollups that stay up to date ("continuous
aggregates"), so weekly stats would be cheap however much history built up. It's worth revisiting
if the weekly job gets slow. Until then it means a different Postgres image and an extension to
keep up with upgrades, for a problem there isn't yet. If it's ever needed, Postgres's own table
partitioning by month on `timeline_item_instances` comes first.

**A column store for analytics (ClickHouse, DuckDB, BigQuery).** These are built for scanning large
amounts of history quickly. The weekly job reads one household at a time, which an index already
makes fast. ClickHouse is another service to run. BigQuery would send household data to Google.
DuckDB is useful for something else: one-off analysis on a copy of the data (DuckDB can read a
`pg_dump` or query Postgres directly), such as deciding thresholds in shadow mode without loading
the production database.

**A product analytics service (PostHog, Mixpanel, Amplitude).** These record what people do in the
browser and come with dashboards. They suit questions about how the app is used, but not this:

- Events come from the browser, so ad blockers, tracking protection and closed tabs drop some of
  them. Suggestions built on missing completions would be wrong.
- The server can't easily use the data to decide what to show someone.
- It sends household activity to a third party, which the privacy section rules out. PostHog can be
  self-hosted, but it needs far more than this server has.

**Event sourcing** (events as the record of each task, with its current state worked out from
them). History would be complete by design. But every part of the app that reads or changes tasks
would have to be rewritten, for little gain over a history table written alongside the current
columns.

**Redis for precomputed stats.** Not needed: the job runs weekly and saves its results in the
`suggestions` table. The app has no Redis now, and adding it for this alone isn't worth it.

**A separate analysis service** (e.g. Python with pandas, reading a replica). It's only worth
having for machine learning, such as predicting which suggestion someone will accept. That needs
months of outcomes to learn from, which the `outcome` column collects. Start with rules in Rails;
the outcomes collected now are what a model could be trained on later.

**Working out stats on every change instead of weekly.** It would keep per-task stats up to date
all the time, but it adds work to every completion, and suggestions don't need to be up to the
minute. The one pattern that's time-sensitive, coming back after being away, can be checked when
the person next opens the app, using `last_seen_at`.

**When to look again:** when the weekly job takes more than a few minutes, when
`timeline_item_instances` passes tens of millions of rows, or when the app moves off a single
server. Then try monthly partitioning first, then TimescaleDB. A separate database comes last,
for a need Postgres can't meet.

### Features that help

Some of these are already in TODO or Under consideration. Each makes suggestions more useful or
gives them something better to suggest.

- **Completion history and stats** (TODO). The same history this needs, shown to people: a task's
  recent completions and per-person stats. Suggestions make more sense when the evidence is there
  to look at.
- **Reminders opt-in prompt** (TODO). The most common fix for overdue tasks is turning reminders
  on.
- **Holiday pause** (Under consideration). The answer to "everything went overdue while I was
  away", and a better suggestion than skipping tasks one by one.
- **"Don't remind me about this" per task** (TODO). For tasks that are always snoozed straight
  after their reminder.
- **Bulk skip / catch up.** Skip this round of every overdue task in one go, with undo. The fastest
  way back from a pile of overdue tasks, and what the coming-back push offers.
- **Snooze reasons.** Optional chips when snoozing: "No time", "Not needed yet", "Away", "Waiting
  on something". One tap, never required. "Not needed yet" points to repeating less often, "No
  time" to spreading tasks out, "Away" to holiday pause. This is the best signal there could be for
  which suggestion to make.
- **Flexible due dates.** "Some time this week" or a due window of a few days, for tasks done on a
  loose schedule. Not overdue until the window ends.
- **Effort weighting** (Under consideration). Shows which tasks are heavy, so "lighten the load"
  suggestions can thin out the heavy ones first, and "who does what" compares effort rather than
  counts.
- **Checklists inside a task** (Under consideration). For large tasks that keep getting put off.
- **Templates** (Under consideration). Sensible repeats from the start mean fewer schedules that
  don't fit, and something to suggest to new households with few tasks.
- **Notify the next person in a rotation** (open question in TODO). Rotating tasks often go overdue
  because nobody noticed it was their turn.
- **More reminder options.** A heads-up the day before, a second reminder time, or quiet hours.
  These give the reminder suggestions more to offer.
- **Spread my week.** A view of how many tasks fall due on each day of the coming weeks, with a
  "Spread these out" button. Also the screen a "too much on one day" suggestion opens.
- **Weekly summary.** An optional Sunday notification: what got done, what's coming, and any
  suggestion. One message a week instead of a separate one for suggestions.
- **Record when a task was really done** (`completedAt`, from the offline editing spike). Without
  it, a task done on Monday and ticked off on Wednesday looks two days late.
- **Snooze notifications** (open question in TODO). Whether the assignee hears when someone else
  snoozes their overdue task changes what the snooze history means.
- **Calendar sync** (Under consideration). People who plan by their calendar may keep to the
  schedule better if tasks are on it.
- **A suggestions page.** Past suggestions, what was applied and how it went, and kinds that were
  turned off, with a way to turn them back on.

### Using an LLM

Not at first. Each suggestion is a specific change to a setting, so rules with written-out text are
predictable, testable, free to run and keep household data on the server. An LLM could come later
for what rules can't express well, such as the wording of the weekly summary. Phase 2, below, covers
where it fits and how, and a learning mechanism to use first.

If it's added, generate the text weekly with the Batch API (50% off). Rough cost, assuming about
2,000 input and 800 output tokens per person per week, sent only for people with a suggestion:

| Model | Per person per month | 1,000 users, 25% with a suggestion |
|---|---|---|
| Opus 5.5 | about $0.05 | about $13 a month |
| Sonnet 5.5 | about $0.03 | about $6.50 a month |
| Haiku 5.5 | about $0.001 | about $0.35 a month |

Sending household data to an LLM provider would need a line in the privacy policy.

### Cost and revenue

- **Running costs are close to nothing.** A weekly batch of queries on the existing server, a few
  small tables, and in-app notifications and web push, which are free.
- **The cost is building it.** Rough sizes:
  - Recording history: 2 to 3 days.
  - Stats, rules and the suggestions table: 3 to 5 days.
  - The card, apply and undo, and settings: 2 to 3 days.
  - Shadow mode and tuning thresholds: ongoing, a few hours a week for the first month.
- **There's no billing, so nothing to earn directly.** The value is retention: people for whom the
  app works keep using it. That's worth most if a paid plan is added later, when there are more
  people to sell it to. The figures are illustrative: if 25% of 1,000 users struggle and
  suggestions keep a tenth of them from leaving, that's about 25 people a month.
- **What to charge for, if anything.** Basic suggestions should stay free: the people who need them
  most are the least likely to pay to be told they're behind, and they're what protects retention.
  The deeper parts (history, per-person and household stats, fairness reports, the weekly summary)
  are what would go into a paid plan.
- `deploy/prod.sh report` gives real user numbers to replace these. Once history is recorded, it
  can also show what share of people are actually struggling.

### Phase 1 build order

1. **Record history.** The `timeline_item_instances` changes and `last_seen_at`. Ship them with
   completion history and stats from TODO, so they're useful straight away.
2. **Shadow mode.** Stats, rules and the `suggestions` table, generating but not showing anything.
   Tune thresholds against real households for a few weeks.
3. **Show them.** The card, apply, dismiss and undo, the setting and the notification. Start with
   the schedule and reminder patterns, which need nothing new. Add the suggestion in the snooze and
   skip toast at the same time: it's the most common case, and it reuses the same apply and undo.
4. **Measure and extend.** Outcomes and reporting. Turn off rules that don't help. Add bulk skip,
   snooze reasons and holiday pause, which open up the rest of the patterns.

### Recommendation for phase 1

Start phase 1 now, whatever happens to the rest. It's small, it's needed for completion history
anyway, and every week without it is a week of history that can't be rebuilt. Then run shadow mode
before anyone sees a suggestion: thresholds that are wrong would make the feature nag, which does
more harm than having no suggestions.

### Open questions for phase 1

- Should "who does what" suggestions go to the household owner as well, or only to the person
  they're about? Only to the person is safer.
- Is one suggestion a week the right limit, or should it adapt, e.g. none in a week when the person
  finished everything?
- Do people want to hear from the app weekly or monthly? Shadow mode can show how many people would
  get a suggestion each week; the limit can then be set to match (see How often it runs).
- Should a suggestion that changes a shared task (its repeat, day or due time) tell the rest of the
  household? It changes their schedule too.
- How long should history be kept? Suggestions need about 8 weeks; per-person stats might want a
  year.
- Should snooze reasons be shown to housemates, or only used for suggestions?

### Phase 2

*Written 2026-12-13, after phase 1 was built.*

Phase 1 suggests changes from fixed rules. Phase 2 checks that they help, learns which ones work for
whom, covers the patterns that needed other features first, and adds an LLM where it does something
the rules can't.

#### What phase 1 built

- **History:** each completion, skip and snooze is a `timeline_item_instances` row, with who did it,
  who it was assigned to and the due date it was acted on. Undo deletes the row.
- **19 rules** in four groups (`Suggestions::ScheduleRules`, `ReminderRules`, `SharingRules`,
  `LoadRules`), run weekly by `suggestions:generate`. Each finds a change and gives it a score; the
  best one not recently offered or turned down is offered.
- **On the spot:** the third snooze or skip in a row offers a change in the toast
  (`Suggestions::OnTheSpot`). **Coming back** after two weeks away offers a fresh start
  (`Generator.welcome_back!`).
- **`suggestions` table:** the change, the values before it (for the "changed since" check and
  undo), the evidence, a score, status, and an outcome measured 4 weeks after it's applied.
- **`SUGGESTIONS=shadow|on|off`**, shadow by default in production, and a suggestions section in
  `deploy/report.sql`.

#### What building it showed

- **Every number is a guess.** The thresholds (`Suggestions::MIN_ACTIONS`, `WINDOW`, each rule's
  cut-offs such as "put off at least half the time") and the scores that rank rules against each
  other (0.3 to 0.9) were picked by hand. Nothing has been checked against real households.
- **Everyone gets the same rules.** Someone who turns down every schedule change and accepts every
  reminder change gets the same mix as everyone else, apart from the "turned down three times"
  cut-off.
- **Outcomes are recorded but not used.** `suggestions.outcome` counts late, snoozed and skipped
  times in the 4 weeks before and after. Only the report reads it.
- **Outcomes can't show cause.** Suggestions are offered when things are at their worst, so they'd
  usually look better afterwards even if the suggestion did nothing (regression to the mean). There's
  no comparison group.
- **The app doesn't know why something was snoozed.** "Not needed yet" and "No time" call for
  different suggestions, and the rules have to guess from timing.
- **Applying a new repeat drops a snooze.** Changing how often a task repeats reschedules it from
  its last completion, as editing does. A task snoozed to next week can come back as due tomorrow.
- **Some patterns weren't built**, because they need features that don't exist yet (see Remaining
  patterns, below).

#### 1. Tune in shadow mode, then turn on

Run shadow mode in production for 3 to 4 weeks before anyone sees a suggestion.

- **Check how often each kind would fire.** The report shows offered, expired and waiting counts by
  kind. Look for kinds that fire for most people (thresholds too loose) or never (too strict).
- **Read a sample by hand.** For a few real households, compare each stored suggestion with the
  task's history (`deploy/local.sh console` on a copy of the data). Would a person agree with it?
- **Check the volume.** If more than about a third of active people would get one every week, raise
  the thresholds. The aim is a suggestion when something's clearly wrong, not every week.
- **Turn on** (`SUGGESTIONS=on`) when the sample reads well and the volume is reasonable. Start with
  the schedule and reminder kinds; the "who does what" kinds involve other people, so add them a few
  weeks later.

#### 2. Measure properly

Before anything learns from outcomes, they need to show cause and effect.

- **Hold some back.** Randomly keep about 1 in 10 suggestions as a comparison group: generated and
  stored with a new status, `held_back`, but not shown. Compare their tasks' next 4 weeks with those
  of suggestions that were applied. The difference is what suggestions actually do.
- **One headline measure:** "troubles per due date", the late, snoozed and skipped times divided by
  the times it was due, before and after. Add whether the person was still using the app 4 weeks on
  (`last_seen_at`), which is the retention the feature exists for.
- **Record the inputs.** Store the numbers each rule looked at (put-off share, typical gap, how late,
  how long the person has used the app, household size) in a new `suggestions.features` column,
  when the suggestion is made. Anything that learns later needs to know what things looked like when
  the suggestion was offered, not what they look like now.
- **Report it:** per kind, applied versus held back: the change in troubles per due date, and
  retention.

#### 3. Learn from answers and outcomes

In stages, each needing more data than the one before. Stages A and B belong in phase 2; C is a
routine task; D waits until there's enough data.

**A. Adapt to each person (no model).** Use their own answers:

- Each kind's score is multiplied by a weight for that person: lower each time they turn it down,
  higher each time they apply it and keep it (not undone). This replaces the "three times and it
  stops" rule with something gradual.
- The weekly limit adapts. Someone who answers "Not now" to most suggestions gets one every 2 to 4
  weeks; someone who applies them keeps the weekly limit.
- It's explainable and needs no extra data: a person's own history is enough.

**B. Learn which kinds work (a bandit).** Replace each rule's hand-picked score with what's been
learned across everyone:

- For each kind, keep two counts: how often it was applied and kept, and how often it was shown and
  not. These give an estimated acceptance rate, smoothed so a kind shown only a few times isn't
  judged on them.
- Multiply acceptance by benefit: how much troubles per due date improved compared with held-back
  suggestions of that kind (from 2).
- **Explore a little.** Ranking only by the estimate would never show a kind that started badly
  again. Thompson sampling draws each kind's score from its estimate's range, so kinds with little
  data still get shown sometimes, and kinds that prove themselves win more often. This is a standard
  "multi-armed bandit", and it's a few dozen lines of Ruby in the weekly job.
- Counts update weekly in `suggestions:generate`. With about 1,000 people and 1 in 4 getting a
  suggestion each week, that's roughly 1,000 a month across 19 kinds, so the common kinds settle in
  a month or two and rare ones take longer.

**C. Tune thresholds from data (by hand, every few months).** Export answered suggestions with their
`features` (no titles or names) and look at where each rule's cut-offs should sit. For example, does
"put off at least half the time" predict acceptance better than "at least a third"? DuckDB on the
export is enough (see Alternatives considered). Change the constants, and keep the reasoning in a
comment.

**D. A model (only if A to C level off).** Predict, from `features`, how likely someone is to apply
a suggestion and how much it would help:

- Logistic regression first: it's a weighted sum, so the trained weights can be saved as JSON and
  applied in Ruby, with no ML service to run. Gradient-boosted trees only if they're clearly better.
- Train offline in Python on the export, and check it on suggestions held out from training.
- Needs a few thousand answered suggestions. Below that, B does as well with far less machinery.
- A contextual bandit (B, but using `features` as well as the kind) combines this with exploring.
  Consider it once D shows the features matter.

Whatever learns, the rules still decide what's offered. Learning only changes which of their
suggestions is offered, and when, so every suggestion stays one a rule can explain and a person can
undo.

#### 4. Where an LLM fits

**Not for deciding what to change.** The rules plus learning are cheaper, testable and explainable,
and each of their suggestions is a change the app can apply and undo. An LLM choosing changes could
propose ones the app can't make, and its mistakes would be hard to find.

**Where it helps:**

| Use | What it does | When |
|---|---|---|
| **Wording** | Writes a suggestion's title and detail from the task's title and the evidence numbers, e.g. "You tend to water the plants every 6 days, not every 3", instead of the fixed text in `Suggestions::Text` | Weekly, in a batch, for suggestions made that week |
| **Snooze reasons** | If snoozing gets an optional free-text reason, sorts it into the same categories as the reason chips ("no time", "not needed yet", "away", "waiting on something") | Weekly, in a batch |
| **Monthly summary** | A short "your month": what got done, what's coming, and any suggestion | Monthly, in a batch, only for people who turn it on |
| **Sense-checking repeats** | From a task's title, roughly how often such a task usually needs doing ("Replace the HVAC filter": every 1 to 3 months), so a suggestion never proposes something unreasonable. The same knowledge could fill in the Templates idea. | When a task is created or renamed |

**How it would work:**

- **A server-side job only.** The weekly job collects what needs wording or sorting and sends it
  through the Batch API (half price, results within a day) with the official `anthropic` Ruby gem.
  On-the-spot suggestions keep their fixed wording: they need to be instant, and waiting for a model
  would slow every snooze.
- **Structured output:** the model returns JSON matching a schema (title, detail, action label),
  checked before use. Anything that fails, is refused or is too long falls back to the fixed text.
  The change itself always comes from the rule, never from the model.
- **Send as little as possible:** the task's title and the evidence numbers. No names, emails,
  household names or other tasks. Housemates' names are filled in afterwards, in Ruby.
- **Check it before anyone sees it.** Build a set of about 50 real suggestions (anonymised), and
  rate the model's wording against the fixed text before rollout. Then compare acceptance between
  the two with the holdout from 2: if LLM wording isn't accepted more often, drop it.
- **Privacy and settings:** sending task titles to an AI provider needs a line in the privacy
  policy, and a setting to turn it off (fixed wording instead). Use a provider account with zero data
  retention if available.
- **A spending cap:** a monthly budget in the job, after which it falls back to the fixed text.

**Cost**, at current list prices with the Batch API's 50% off, for about 1,000 active people with 1
in 4 getting a suggestion each week (about 1,075 suggestions a month):

| Use | Tokens each | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|---|
| Wording | ~600 in, ~150 out | about $0.07 a month | about $1.45 a month | about $2.90 a month |
| Monthly summary (all 1,000 people) | ~2,000 in, ~400 out | about $0.20 a month | about $4 a month | about $8 a month |

All of these are small next to the server. Choose the model by the 50-suggestion check, not the
price: wording and sorting are simple tasks, so start by comparing the smaller models with Opus on
that set.

#### 5. Remaining patterns, and the features they need

| Feature | Patterns it opens up |
|---|---|
| **Snooze reasons** (optional chips when snoozing) | "Not needed yet" → repeat less often; "No time" → spread tasks out; "Away" → holiday pause. Also the best input for learning (3) |
| **Holiday pause** | "Everything went overdue while you were away" → pause next time, instead of a fresh start afterwards |
| **A heads-up the day before** | "Done straight after the overdue notice, never before" → get a heads-up the day before |
| **Flexible due dates** | "Always done a day or two after it's due" → give it a looser deadline |
| **Effort weighting** | "Lighten the load" chooses heavy tasks first; "who does what" compares effort, not counts |
| **Templates** | "Only 1 or 2 tasks after the first week" → add common ones |
| **"Don't remind me about this" per task** | A task that's always snoozed straight after its reminder |

Patterns from the list above that need nothing new, but weren't built in phase 1:

- Snoozed by the same amount each time → move the schedule by that much.
- Completion rate down by a third over 4 weeks → the 3 tasks put off most, each with its suggestion.
- Notifications unread for weeks → turn on push, or get fewer reminders.
- Pushes failing on every device → turn reminders on again on this device.
- The device's time zone differs from the saved one → check the time zone.
- Your turns at a rotating task are late and others' aren't → swap turns, or leave the rotation.
- No repeat and no due date, never done → give it a repeat or a date.

**Also decide:** when a new repeat is applied, should the task keep a later snoozed date rather than
being rescheduled from its last completion? Keeping the later of the two is probably what people
expect.

#### Architecture changes

- **`suggestions`:**
  - a `held_back` status;
  - `features` (jsonb), the inputs at the time;
  - `wording` (jsonb), the LLM's text if there is any, which `Suggestions::Text` prefers when
    present;
  - `variant`, which wording was used, for comparing.
- **Per-person weights** (A): a small `suggestion_preferences` table (user, kind, weight), or a
  jsonb column on `users`. Updated whenever a suggestion is answered.
- **Learned scores** (B): a `suggestion_kind_stats` table (kind, applied and kept, shown and not,
  benefit), recomputed by the weekly job. `Generator.offer_to!` ranks by rule score × learned score
  × the person's weight, with Thompson sampling.
- **Snooze reasons:** `timeline_item_instances.reason` (a fixed list) and `reason_text` (free text,
  optional).
- **LLM:** a `Suggestions::Wording` module that builds batch requests and stores results, run from
  `suggestions:generate`; the `anthropic` gem; `ANTHROPIC_API_KEY` in `/opt/housemate/.env` and
  `docker-compose.prod.yml`; and the user setting to turn it off.
- **Export:** `bin/rails suggestions:export` writes answered suggestions with `features`, kind,
  status and outcome, without titles or names and with ids hashed, for C and D.

#### Order and rough sizes

1. **Shadow tuning, then turn on:** a few hours a week for 3 to 4 weeks.
2. **Holdout, `features` and the report comparison:** 1 to 2 days. Do this before turning on, so
   the comparison group exists from the first suggestion people see.
3. **Per-person weights (A) and learned scores with Thompson sampling (B):** 2 to 3 days.
4. **Snooze reasons:** 1 to 2 days, then the patterns they open up.
5. **The unbuilt patterns that need nothing new:** 2 to 3 days.
6. **Holiday pause and the day-before heads-up:** 2 to 3 days each.
7. **LLM wording, as an experiment:** 2 to 3 days including the 50-suggestion check. Only once the
   holdout exists, so its effect can be measured.
8. **Monthly summary:** about 2 days, with or without an LLM.
9. **A model (D):** only once there are a few thousand answered suggestions.

#### Recommendation for phase 2

Do 2 now, before turning suggestions on, so every suggestion people see can be compared with ones
they didn't. Then tune in shadow mode and turn on. After that, per-person weights and the bandit (3A
and 3B) will do more for how well suggestions land than an LLM will. Add snooze reasons next: they're
the best single input for both the rules and learning. Treat LLM wording as an experiment that has
to beat the fixed text on acceptance, and keep the decisions in the rules.

#### Open questions for phase 2

- How big should the holdout be? 1 in 10 gives a usable comparison within a couple of months at
  1,000 users. Fewer people would need a larger share or a longer wait.
- Should held-back people be told they're in a comparison group, or is a line in the privacy policy
  enough?
- Should learning (A and B) be per household as well as per person? Households may differ more than
  individuals.
- If an LLM is added, should it be opt-in, or on by default with a setting to turn it off?
- Should a monthly summary replace the weekly suggestion for people who'd rather hear less?

## Holiday pause

*Written 2026-12-14. Built 2026-12-15; see CHANGELOG. Decided: ended early, tasks carry on from
that day; one person's pause leaves shared tasks active for the others; leftovers keep their expiry
reminders. Built differently: moved due dates are recorded in `paused_due_dates` rather than as
timeline_item_instances, so a task's history and the suggestion stats don't see them at all; and
a person's pause covers them in every household they're in.*

Say you're away for a set of dates, and while you're gone your tasks don't go overdue, don't send
reminders, and aren't waiting for you as a pile when you get back. It's the answer to "everything
went overdue while I was away", and a better suggestion than skipping tasks one by one (see
"Features that help" under Suggestions). Roughly 2 to 3 days.

### Scope

- **Whole household:** pauses every shared task, plus each member's private tasks.
- **One person:** pauses only that person's tasks:
  - A task assigned only to them is paused.
  - A task with several people assigned stays active for the others.
  - Unassigned tasks aren't affected.
  - On a rotating task, their turns pass to the next person while they're away. The rotation order
    stays the same, so they're back in line when they return.
- Pausing a single task (e.g. watering the garden over winter) is a separate entry in TODO.md. It
  could share the data and rules below.

### Data and rules

- A new `pauses` table: `household_id`, `user_id` (blank means the whole household), `starts_on`,
  `ends_on`, `created_by`. It broadcasts changes the same way `CareTrip` does
  (`BroadcastsHouseholdChanges`).
- Pauses can be planned ahead, ended early or extended. They have a maximum length, maybe 3 months.
- Anyone can pause themselves. Any member can pause the whole household, and everyone can see it.

### What happens to due dates

- **Repeating tasks:** any due date that falls in the pause is dropped. The next due date is the
  first one on or after the return day, using `repeat_days` and the task's time zone. Without this,
  everything would be due the day you get back.
- **One-offs:** a due date inside the pause moves to the return day. Tasks with no due date aren't
  affected.
- **Recording:** `timeline_item_instances` marks these as *paused*, not as skips. Otherwise
  per-person stats would look worse, and the suggestion rules that look for skipped tasks would be
  triggered by the trip.

### Reminders and notifications

- `TaskReminder.send_due!` skips paused tasks, including overdue notices.
- A heads-up the day before you're back: "Back tomorrow: 4 tasks due this week."
- When someone's pause starts, housemates are told only about turns that now fall to them. Nobody
  gets a "Sam is away" message.

### Interface

- A "Going away" option in the account menu and in the household settings.
- A banner on the timeline ("Paused until Dec 28"), and a small "away" badge next to that person's
  name in assignee lists.
- Paused tasks are dimmed, not hidden.
- In the UI, call it "Away" or "Pause while away" rather than "holiday", since the app is written
  for US users first.

### Links to existing features

- **Pet trips:** planning a pet-care trip in "Going away" offers "Pause tasks for these dates
  too?", and pausing offers the pet trip the other way round. Housesitting (TODO.md) would fit
  the same flow: the tasks the sitter covers carry on, and the rest are paused.
- **Suggestions:**
  - The "coming back" fresh start (`Suggestions::AWAY_FOR`) isn't offered if a pause covered the
    time away.
  - It enables the two planned patterns that are waiting for this feature: "Pause it while you're
    away" and "Next time, pause while you're away".
- **Snooze reasons:** if those get built, choosing "Away" offers a pause.

### Open questions

1. When a pause ends early, should the dropped due dates come back, or does it simply start from
   that day? Starting from that day is simpler and probably what people expect.
2. Should a person's pause also pause tasks that are assigned to them and others? Probably not:
   keep those active for the others.
3. Should a household pause also pause leftovers' expiry reminders?

## Repeat schedules

*Written 2026-12-15. Built 2026-12-15 (all four steps); see CHANGELOG.*

A weekly task can be due on chosen days ("every week on Monday, Wednesday and Friday"). This does
the same for monthly and yearly tasks:

- "Monthly on the 1st and 15th"
- "Monthly on the second Monday"
- "Yearly on April 10 and December 10"

It also stops monthly and yearly tasks drifting. Without chosen days, a task is due one interval
after it was last done (`next_due_after`), so a monthly task done on the 3rd is next due on the
3rd, and it creeps later each time someone's late. With chosen days it stays on the calendar.

Adding these to the fields there are now (`frequency_value`, `frequency_unit`, `repeat_days`)
would make `repeat_days` mean three different things, depending on the unit, and need two more
columns for "second Monday". So the first step is to replace those fields with one schedule.

### Two kinds of repeat

There are two, and the app should say which a task has:

- **After it's done:** "every 2 weeks" is 2 weeks after it was last done. Done late, the
  schedule moves. Suits cleaning: vacuuming, the bathroom, changing the sheets.
- **On set days:** Mondays, the 1st, the second Monday, April 10. Done late, it's still next due
  on the next set day. Suits the bins, rent, filters, and anything else tied to the calendar.

Today a task is on set days only if it's weekly with days chosen, and nothing says so.

### What can be chosen

| Repeats | On set days | Example | Badge |
|---|---|---|---|
| Weekly | Days of the week | Bins on Monday and Thursday | "Every Mon, Thu" (as now) |
| Monthly | Days of the month, and "Last day" | Rent on the 1st; filters on the 1st and 15th | "Monthly on the 1st and 15th" |
| Monthly | A weekday in the month | Deep clean on the second Monday | "Monthly on the second Monday" |
| Yearly | Dates | Smoke detectors on April 10 and December 10 | "Yearly on Apr 10 and Dec 10" |

Without set days, the badge says it's from when it was done: "2 weeks after it's done".

- **Days of the month:** any of 1 to 31, and "Last day". In a month without the chosen day (the
  31st in April), it's due on the last day.
- **A weekday in the month:** first, second, third, fourth or last, of a weekday. Several are
  allowed: "first and third Saturday", or "second Monday and last Friday". There's no "fifth":
  most months don't have one, and "last" is what people mean. A monthly task uses days of the
  month or weekdays in the month, not both.
- **Yearly dates:** up to 12 dates, each its own month and day. "In April and October" is
  April 1 and October 1. February 29 is due on February 28 in other years.
- **Every few weeks, months or years:** once this period's set days are past, it's due on the
  first of them in the period it next repeats in. "Every 2 years on April 10" is every other
  April 10.

### First due date

Choosing set days (from none, or changing which), a task is first due on the next of them, today
included, whether or not it's been done before. For example, set up on December 15, 2026,
"monthly on the second Monday" is first due on January 11, 2027 (December's was the 14th).

This applies to weekly tasks too. Today a weekly task that's been done before is scheduled from
its last completion (`reschedule`), so choosing days can make it overdue straight away; that
changes to match.

Changing anything else (the title, who it's assigned to, the due time) doesn't move it.

### Storing it

One `schedule` column (jsonb) replaces `frequency_value`, `frequency_unit` and `repeat_days`. A
one-off has no schedule (null), as `frequency_unit: never` does now. `due_time` stays its own
column: it applies to any schedule, and to one-offs.

```json
{ "every": 2, "unit": "weeks" }
{ "every": 1, "unit": "weeks", "weekdays": [1, 3, 5] }
{ "every": 1, "unit": "months", "days": [1, 15] }
{ "every": 1, "unit": "months", "days": [-1] }
{ "every": 1, "unit": "months", "weekdays_of_month": [{ "week": 2, "weekday": 1 }] }
{ "every": 1, "unit": "months", "weekdays_of_month": [{ "week": 1, "weekday": 6 }, { "week": 3, "weekday": 6 }] }
{ "every": 1, "unit": "years", "dates": ["04-10", "12-10"] }
```

- `unit` is days, weeks, months or years. `every` is 1 or more.
- Which set days a unit can have: `weekdays` (0 is Sunday) for weeks; `days` (1 to 31, and -1 for
  the last day) or `weekdays_of_month` (week 1 to 4 or -1 for the last; weekday 0 to 6) for
  months; `dates` ("MM-DD", up to 12) for years. Days have none. Any other mix is refused when it's saved.
- With any set days it's on set days; with none, it's after it's done.
- Lists are kept sorted and without repeats, so two schedules that mean the same are equal.

A `Schedule` value object reads and checks it, and holds the rules that are now spread across
`TimelineItem`, `Suggestions::Interval` and the client:

- `#next_after(time, zone)`: the next due date. After it's done, one interval on; on set days,
  the next set day later in this period, or the first in the period it next repeats in.
- `#first_due(today)`: the next set day, today included (the first due date rule above).
- `#on_set_days?`, `#valid?` and its errors.
- `#label`: the badge wording, also used in suggestions and in the form.
- `#to_rrule` for calendar sync later (TODO.md): `FREQ=MONTHLY;BYDAY=2MO`,
  `FREQ=MONTHLY;BYMONTHDAY=1,15`, `FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=10` (one rule a date, as iCal
  can't pair months with their own days).

**Why not store an iCal rule (RRULE)?** iCal has no "after it's done", which is Housemate's most
common kind. It skips months without a chosen day rather than moving to the last day. And "every
2 weeks" counts from a fixed start date, which would have to move each time a task is done late.
So the schedule stays Housemate's own, and it's turned into iCal rules for calendar sync.

**GraphQL:** a `schedule` object type and input in place of the three fields, and `repeatLabel`
(`Schedule#label`), so the badge, suggestions and the form all word it the same way. The client
is the only user of the API, so both change in one deploy.

### Moving to it

- **Migration:** fills `schedule` from the three fields for every task, including ones in the
  recovery bin, then drops them. Weekly `repeat_days` become `weekdays`; `never` becomes null.
- **Suggestions:** `change` and `previous` hold task attributes (`frequency_value`,
  `frequency_unit`, `repeat_days`), and undo puts `previous` back. Rewrite them in the same
  migration, for every suggestion, so suggestions already applied can still be undone. The rules
  then propose a schedule:
  - `RepeatLessOften`, `MatchHowOftenDone` and `RepeatMoreOften` change `every` and `unit`, and
    only apply to tasks without set days (`!on_set_days?`), as now.
  - `MoveToDay`, `DropDays` and `LoadRules::SpreadOut` change `weekdays`, and only apply to
    weekly tasks.
  - `StopRepeating` sets the schedule to null.
  - `Suggestions::Interval` keeps working out a repeat from a number of days, and returns a
    schedule.
- **Templates:** `TaskTemplates` gets a schedule for each, which allows set days where they help
  (HVAC filter monthly on the 1st).
- **Client:** the forms, badge, templates and recovery bin (about 13 files) use `schedule` and
  `repeatLabel`.
- **Report:** `deploy/report.sql` doesn't read these fields, so it's unaffected.

### Interface

The task form is already a full screen tall on phones, so the schedule moves off it:

- **A "Repeats" row** shows the label ("Monthly on the second Monday ›"). Tapping it opens a
  sheet.
- **Presets from the due date**, as calendar apps do. With Monday, January 11 picked, the sheet
  offers: Every week on Monday; Every 2 weeks on Monday (common for bins and recycling); Monthly
  on the 11th; Monthly on the second Monday; Yearly on January 11; and Never. Most people never
  need more.
- **Custom…** opens the editor:
  - "Every [n] [days | weeks | months | years]".
  - A switch: "After it's done" or "On set days". Choosing set days turns it on.
  - On set days, by unit:
    - **Weekly:** day chips, as now.
    - **Monthly:** two tabs. "On days": a 31-day grid and "Last day". "On the…": rows of
      [first to last] [weekday], with "Add another". The 29th to 31st carry a note that shorter
      months use the last day.
    - **Yearly:** a list of dates, each a month and a day select (only days that exist in that
      month), with "Add a date", which goes once there are 12.

### Order and rough sizes

1. **One schedule:** 2 to 3 days. `Schedule`, the migration (with suggestions' `change` and
   `previous`), GraphQL, the rules, templates and the client, with no new options yet: everything
   works as now, and weekly tasks get the first due date rule. The "Repeats" sheet with presets
   comes with it.
2. **Monthly on days of the month:** 1 to 2 days, mostly the editor's grid.
3. **Yearly on dates:** 1 to 2 days.
4. **Monthly on a weekday in the month:** 1 to 2 days, mostly the editor's "On the…" tab.
