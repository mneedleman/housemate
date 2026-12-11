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
