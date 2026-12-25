# Changelog

Features added to Housemate, newest first, by the date they were committed. Dependency updates and
internal refactors are left out. Planned work lives in [TODO.md](TODO.md).

## 2026-12-24

- **Paid features.** Care sheet links for sitters and babysitters, points and allowance, kids with
  two homes, and stats are part of No Butler Plus. The Stats page stays in the menu for everyone,
  with done one-offs and "Make recurring"; a task's recent history stays in its details. Without it, those buttons are hidden and the API refuses
  the actions. Sharing care info as text stays free, links for trips already planned keep working
  until they end, and kids keep the points they've earned.
- **Bot check on sign-up and password reset.** Most people won't notice it; anyone Cloudflare isn't sure about gets
  a checkbox to tick.
- **Accounts are created when you open the confirmation link,** not when you fill in the sign-up form.
- **Accounts never confirmed are deleted after 30 days,** if they have no household or tasks.
- **Tasks no longer have a due time.** They're due on a day, and turn overdue the day after. Existing due times
  are dropped, along with any pending suggestions to change one.
- **A "Due today" section** on the timeline, between Overdue and Due soon.
- **The shopping list works offline,** on the web and in the app. Changes show straight away and sync when you're
  back online, and a banner says when you're offline.

## 2026-12-22

- **Plans.** Households can be on Plus, and people can have Plus of their own. The free plan
  includes one household: creating or joining another (by invitation) needs Plus, unless that
  household is on Plus. Anyone already in more than one keeps them. Households on Plus show a Plus
  badge.
- **Feature flags** for system admins, who turn features on for everyone, some people or
  particular households from "Feature flags" in their account menu.
- **The landing page is at `/` for everyone.** Signed-in visitors are no longer sent on to the
  dashboard; it's at `/dashboard`.
- **"Page not found"** for links to pages that don't exist, instead of being sent to the dashboard.

## 2026-12-17

- **Kids,** in the menu, on the web and the phone app. Add your kids to a household without
  giving them an account; they're assigned tasks and take turns like anyone else. Each kid's page
  has their tasks, allowance, parents and care info (daily routine, medications, doctor and
  emergency contacts, school and pickup, house rules), with "Share care info" to send it as text.
- **A kid's own screen.** "Open Sam's tasks" turns the phone into big, simple cards for what's due
  today and this week, with steps to tick and an "I did it!" button. If their tasks are checked
  (on by default), a grown-up approves what they tick off or sends it back with a note, from the
  dashboard, the Kids page or the task itself; ticking the task off approves it too.
- **Steps inside a task.** A task can have a checklist, ticked off one step at a time, which
  starts fresh each time it comes round. The kids' templates come with steps.
- **Points and allowance.** Tasks can carry points that kids earn each time they're done. A kid's
  page shows what they've earned and lets a parent pay it out, as money (set what a point is worth)
  or a reward.
- **Babysitting.** Plan babysitting from the Kids page, or add kids to a pet trip: the sitter's
  care sheet link shows each kid's first name, age, allergies and care info, and stops working at
  the end of the last day.
- **Kids with two homes.** A parent makes a one-time code that the kid's other parent uses to add
  them to their household. Each home sets when the kid is there, every other week or on set days,
  and their tasks there are only due on those days, with turns passing to the next person while
  they're away. The kid's other parents are told when they're added to another home.
- **Reminders go to parents.** Kids never get notifications: reminders and overdue notices about
  their tasks, and their turns coming round, go to their parents.
- **Terms and privacy policy updated** for kids, effective December 31, 2026.
- **"Don't remind me about this," per task,** in a task's menu: no more reminders or overdue
  notices about that task for you. Housemates still get theirs. It's offered on repeating tasks
  that are yours or unassigned, and the same menu item turns reminders back on.
- **No more doing things twice by accident.** Two housemates marking the same task done at once,
  or skipping it, no longer moves it on twice or skips someone's turn: the second is told it's
  already changed. Undoing, snoozing or ticking off a shopping item twice is harmless, as is opening
  an invitation link again after joining. Adding a task again after an error that hid that it had
  been added no longer adds it twice.

## 2026-12-15

- **Renamed to We Have No Butler** ("No Butler" for short), at nobutler.com: the app, emails,
  notifications, landing page, terms and privacy policy, and the link preview image.
- **Shopping list,** in the menu: one list shared by the household. Add an item with an optional
  note ("2", "the oat one"); adding something already on the list says so instead. Tick items off
  in the store and they move to "Got it" with who bought them, for a couple of days, so a mistaken
  tick can be undone. What's bought most often can be added again in one tap. Housemates see changes
  live. A leftover's menu has "Add to shopping list".
- **Completion history and stats.** A task's details show its last 10 completions, skips and
  snoozes: who, when, and whether it was done on time. A new Stats page (in the menu) shows, for a
  week, 30 days, 90 days or a year, how much each person in the household has done and their share
  of it, how often they and each task are done on time, and what was skipped or snoozed. Housemates'
  private tasks aren't counted. It also lists done one-offs, each with "Make recurring", which gives
  it a repeat and puts it back on the timeline, scheduled from when it was done.
- **Holiday pause.** "Going away" in the account menu (and on each household) pauses your own
  tasks, or every task in a household, for a set of dates. Due dates that fall in it move to the
  first one after you're back, and nothing sends reminders meanwhile. Tasks you share with others
  stay active for them, and your turns on rotating tasks pass to the next person, who's told. Paused
  tasks are dimmed on the timeline, a banner shows the pause with "I'm back" to end it early, and
  housemates see "(away)" by your name. The day before it ends, you hear what's due that week.
  Planning a pet trip can pause the household's tasks for the same dates.
- **Repeat schedules.** Repeating tasks can now be due on set days in a month or a year, not just
  a week: "Monthly on the 1st and 15th", "Monthly on the last day", "Monthly on the second Monday",
  "Yearly on April 10 and December 10" (up to 12 dates). The Repeats field offers presets based on
  the due date, plus a custom editor that switches between "After it's done" and "On set days".
  Badges say which kind a task is ("2 weeks after it's done"). Picking set days makes the task due
  on the next of them, today included. The HVAC filter and smoke detector templates now fall on the
  1st of the month.
- **Reminders prompt.** Once you can see three or more tasks, the timeline offers to turn on push
  notifications in one tap. It only appears where push can work and isn't already on, on this
  device or another, and waits while a suggestion is showing. Dismiss it once and it's gone for
  good, on every device.
- **Privacy policy and terms of service,** at `/privacy` and `/terms`, linked from the landing page
  and the sign-up forms. Signing up counts as agreeing to them; people who signed up before they
  existed are asked to agree once, the next time they open the app.
- **Account page,** in the menu: your settings in one place, links to the terms and privacy
  policy, and how to contact us.
- **Suggestions are shown in production** (`SUGGESTIONS=on`), after running in shadow mode.
- Maintenance: about 1 in 10 suggestions is held back at random and never shown, as a comparison
  group, and each one stores the numbers the rules looked at when it was made. A month on, every
  suggestion's outcome is measured (troubles per due date and whether the person's still using the
  app), and `deploy/prod.sh report` compares the ones offered with the ones held back.

## 2026-12-14

- **Templates.** Ready-made tasks for the things most households need to do (vacuuming, cleaning
  the bathroom, changing the sheets, replacing the HVAC and water filters, testing the smoke
  detectors and more), each with a sensible repeat already filled in. Start a new task from one,
  or, on an empty timeline (such as a new household's), tick several and add them all at once.
  Any the household already has are left out.
- **Pets.** A new Pets page (in the menu) keeps each pet's care info in one place for the whole
  household: feeding, medications, daily routine, vet and emergency contacts, where things are, and
  notes a sitter should know, along with breed, birthday, weight, allergies and microchip number.
  Anyone in the household can add or edit pets, a section at a time.
- **Going away.** Plan a trip with who's looking after which pets, and copy a care sheet link to
  send them: a read-only page with everything about those pets, no account needed. The link stops
  working the day after the trip ends, or as soon as it's ended or canceled.
- **Share care info as text**, for a sitter who isn't on Housemate: "Share care info" on a pet's page,
  or on the Pets page for every pet (just the trip's pets, with its dates and note, when one is
  planned). Phones open the share sheet to send it by text or email; elsewhere it's copied.

## 2026-12-13

- **Suggestions.** When a task isn't working out, Housemate suggests a change you can make in one
  tap, with undo: repeating it less often (or more often), moving it to the day it's usually done,
  dropping days it's never done on, changing or removing its due time, making a task that's only ever
  put off a one-off, or taking the date off a long-overdue one-off. It also suggests turning on
  reminders, unmuting a household or turning overdue notices back on when tasks go overdue without
  them, sending reminders at the hour you get things done, handing over or sharing tasks a housemate
  keeps doing, taking turns at shared tasks that go overdue, moving a task off a crowded day, and
  skipping a pile of overdue tasks to start fresh. One shows at the top of the timeline at a time,
  at most one new one a week, with "Not now" and "Don't suggest this". Snoozing or skipping a task a
  third time in a row offers a change straight away. Coming back after two weeks away with tasks
  piled up offers a fresh start. Suggestions are only ever shown to the person they're about, and can
  be turned off in Notifications settings. In production they start in shadow mode (worked out but
  not shown) until `SUGGESTIONS=on`; see deploy/README.md.
- Each completion, skip and snooze is now recorded, with who did it and who the task was assigned to,
  so suggestions (and, later, completion history) have something to go on. Undoing removes it.
- Maintenance: `deploy/prod.sh report` shows suggestions by kind: how many were offered, seen,
  applied, undone and turned down, and whether applied ones helped.

## 2026-12-11

- **Skip a task this time.** "Skip this time" in a repeating task's menu passes over the time it's
  due without doing it: it's due the time after instead (an overdue task moves on until it's due in
  the future again), keeping its due time and chosen days. It isn't marked done, so its last-done
  date stays and, if it takes turns, whoever has it keeps it. The skip is recorded for the task's
  history, and undo puts the old due date back.

## 2026-12-10

- **One-off tasks.** Choose "Never" under "Repeats" for a task that only needs doing once. It can still
  have a due date and be assigned to people (but not take turns), and once it's marked done it
  comes off the timeline, with undo to bring it back. One-offs don't get reminders or overdue
  notices. A repeating task can be made one-off and back again.
- Disabled form fields now look disabled: greyed out, with a dashed border.
- **Updates arrive without a hard refresh.** After a deploy, the app moves onto the new version
  by itself: straight away, or as soon as no form is open and nothing's being typed. An installed
  app left open checks for a new version every hour and whenever it's brought back to the screen.

## 2026-12-09

- **Change your name** from the account menu. Housemates see the new name straight away, in their
  member lists and on the tasks assigned to you.
- **Assign a task to several people.** When adding or editing a task, choose "People" under "Assigned to"
  and pick one or more members. Each of them gets its reminders and overdue notices, and the badge shows
  "You and Alex", or "Alex +2" with the full list on hover. Someone leaving the household or deleting
  their account is taken off, leaving the others on it; if the owner chooses to take over a removed
  member's tasks, they take that member's place. A task that takes turns is still one person's at a time,
  so it can't also have several assignees.
- **Due times.** A task can have a "Due by" time next to its next due date. Every due date keeps that
  time, including after it's done or snoozed. The task's badge shows the time when it's due today, tomorrow
  or was due yesterday, and the task is overdue as soon as the time passes.
- **Repeat on chosen days.** A weekly task can be due on one or more days of the week, for example Monday
  to Friday. Doing it makes it due on the next chosen day. Doing it early doesn't make it due again for
  the same day. Every 2 weeks or more, it skips the weeks in between. The repeat badge reads "Every
  weekday", "Every weekend" or "Every Mon, Thu".
- **Take turns on a task.** When adding or editing a task, choose who does it: no one, one person, or
  "Take turns" between two or more members in an order you set, starting with whoever you pick. Each time
  the task is done it passes to the next person (undo passes it back). The assignee badge shows a rotation
  icon, hovering it shows the order, and marking it done says whose turn is next. If someone leaves the household, the rotation skips them; with fewer than two people
  left, it stops rotating. Private tasks can't rotate.
- Maintenance: `deploy/prod.sh report` prints usage stats (users, households and tasks, in total and new in
  the last week, plus what each new verified user has done), and `deploy/local.sh` runs the same commands
  against the local dev stack.
- Fix: some browsers kept showing an old version of the app for hours after a deploy. Its pages
  (`/dashboard` and the rest) now tell browsers to check for a new version on every load.

## 2026-12-08

- **Snooze a task.** Push a task's next due date to tomorrow, in 3 days, next week or a date you pick, from
  its menu, with undo. Anyone in the household can snooze a task, with a warning when it's assigned to
  someone else. The form shows when the task is (or was) due.
- **Mute a household's reminders.** Choose which households you get reminders and overdue notices for,
  in Notifications settings or with Mute on a household's row on the Households page. Muted households
  show a "Muted" badge. It's per person, so the rest of the household still hears about its tasks.
- **Private tasks.** When adding or editing a task, choose "Only me" under "Who can see it" so only you
  can see it, not even the household's owner. New tasks are shared by default, and private tasks can't
  be assigned. Leaving a household (or deleting your account) deletes your private tasks there.
- **Time zones follow your device.** Reminders keep to your local time when you move or travel, unless you
  pick a time zone by hand from the new searchable list in Notifications settings.
- Fix: existing accounts without a time zone were treated as UTC, so 9am reminders arrived at 1am Pacific.

## 2026-12-07

- **Push notifications.** Turn them on per device in the new Notifications settings (account menu). Every
  notification in the bell is also pushed to those devices; tapping one opens the relevant page.
- **Task reminders.** Tasks repeating monthly get a reminder the day before they're due; yearly ones a week
  before.
- **Overdue notices** when a task is 1 day and 5 days overdue, each of which can be turned off.
- Reminders and notices go to the task's assignee, or to everyone in the household when it's unassigned,
  at the hour each person chooses, in their own time zone.
- **Send test notification** button in Notifications settings.
- Tasks can now repeat every N **years**.
- **Add to Home Screen help** on phones: a header button with steps for iPhone and Android, and one-tap
  install where Chrome offers it. Can be hidden; the steps stay in the account menu.
- Maintenance: daily dependency security audit in CI, and a pre-push audit hook.

## 2026-12-04

- **Recovery bin.** Deleted tasks and leftovers are kept for 30 days and can be restored, or deleted for good.
- **Undo** for completing and deleting, from the confirmation toast.
- **Notifications** bell, starting with telling a household's owner when a member leaves.
- **Assign tasks** to a member of the household.

## 2026-12-03

- Mark a leftover **eaten** with a single tick, no confirmation needed.
- Round "done" tick on tasks that shows the completion landing.

## 2026-12-02

- Fix: editing a task that repeats every 1 day/week/month no longer fails.

## 2026-11-30

- Public **landing page**, link previews and search engine basics (robots.txt, sitemap).

## 2026-11-29

- **Installable app (PWA)**: add it to a phone's Home Screen or install it on a computer; opens instantly.
- **Account management:** delete your account (handing your households to another member), leave a
  household, and owners can remove members.
- **Live updates:** changes made by housemates appear without refreshing.
- **Edit and delete leftovers.**
- Households moved into the menu on phones; dynamic colors retuned.

## 2026-11-28

- **Change password**, **email verification**, **password reset**, and "sign out other devices".
- Security hardening: login throttling, revocable sessions, accounts can't be probed by email.
- **Next due date** can be set and edited on tasks, with a button to clear dates.
- **Dynamic item colors** option: shade tasks by how far through their repeat cycle they are.
- Leftovers and the dashboard follow the households you've selected.
- Error reporting (Sentry).

## 2026-11-27

- **Household owners** and **email invitations** to join a household.
- Timeline can show tasks from several households at once.
- New app layout: sidebar on desktop, tab bar on phones.
- Automated tests, deploy to production on every push, and weekly database backups.

## 2026-11-25

- Rebuilt as one web app (the separate mobile app was retired), with the whole stack running in Docker.

## Earlier development (2024-05 – 2025-07)

- **2025-07:** Experimental Expo mobile app with login and households (later retired).
- **2025-06:** Web client moved to Vite and Tailwind; first create-task form.
- **2025-03:** Docker setup and the first API test suite.
- **2025-02:** Sign up, and switching between households.
- **2025-01:** Households page; repeat frequency in days, weeks or months; tracking when a task was last done.
- **2024-12:** Rails GraphQL API with login; recurring tasks on a timeline, households, leftovers and a dashboard.
- **2024-05 – 2024-10:** First prototypes (Go/Gin API, then Rails) with a React front end.
