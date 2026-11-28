import type { TimelineItemFragment } from "src/__generated__/types"
import { DAY_MS, daysFromToday, relativeDay, startOfDay, toDate, type Urgency, urgencyOf } from "src/utils/dateUtils"

export type TimelineStatus = Urgency | "unscheduled"

export const frequencyLabel = ({ frequencyValue, frequencyUnit }: Pick<TimelineItemFragment, "frequencyValue" | "frequencyUnit">) => {
  if (!frequencyValue || !frequencyUnit) return null
  return frequencyValue === 1 ? `Every ${frequencyUnit}` : `Every ${frequencyValue} ${frequencyUnit}`
}

export const statusOf = (item: Pick<TimelineItemFragment, "dueAt">): TimelineStatus => {
  const due = toDate(item.dueAt)
  return due ? urgencyOf(due) : "unscheduled"
}

export const dueLabel = (item: Pick<TimelineItemFragment, "dueAt" | "lastCompletedAt">) => {
  const due = toDate(item.dueAt)
  if (!due) return item.lastCompletedAt ? "No repeat set" : "Not started"
  const days = daysFromToday(due)
  if (days < 0) return `Overdue · ${relativeDay(due)}`
  if (days === 0) return "Due today"
  return `Due ${relativeDay(due)}`
}

/** Soonest first; unscheduled items last. */
export const byDueDate = (a: Pick<TimelineItemFragment, "dueAt">, b: Pick<TimelineItemFragment, "dueAt">) => {
  const da = toDate(a.dueAt)?.getTime() ?? Infinity
  const db = toDate(b.dueAt)?.getTime() ?? Infinity
  return da - db
}

/**
 * Dynamic item colors: where an item sits in its repeat cycle, from 0 (calm) to 1 (urgent).
 * `delta % frequency + (overdue ? 1 : 0)`, divided by the frequency, where delta is the days
 * until due (or the days overdue) and frequency is the repeat interval in days. A weekly item
 * 9 days overdue is 9 % 7 + 1 = 3, so 3/7. Null when the item has no due date or frequency.
 */
export const cycleFraction = (item: Pick<TimelineItemFragment, "dueAt" | "lastCompletedAt">) => {
  const due = toDate(item.dueAt)
  const last = toDate(item.lastCompletedAt)
  if (!due || !last) return null

  // Measured from the real dates, so a monthly item uses that month's actual length
  const frequency = Math.round((startOfDay(due).getTime() - startOfDay(last).getTime()) / DAY_MS)
  if (frequency <= 0) return null

  const days = daysFromToday(due)
  const overdue = days < 0
  return ((Math.abs(days) % frequency) + (overdue ? 1 : 0)) / frequency
}

/** Status bar color for a cycleFraction: accent → warn → danger. */
export const cycleColor = (fraction: number) => {
  const t = Math.min(Math.max(fraction, 0), 1)
  return t <= 0.5
    ? `color-mix(in oklab, var(--color-warn) ${t * 200}%, var(--color-accent))`
    : `color-mix(in oklab, var(--color-danger) ${(t - 0.5) * 200}%, var(--color-warn))`
}
