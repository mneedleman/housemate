import type { TimelineItemFragment } from "src/__generated__/types"
import { DAY_MS, daysFromToday, relativeDay, startOfDay, toDate, type Urgency, urgencyOf } from "src/utils/dateUtils"

export type TimelineStatus = Urgency | "unscheduled"

export const frequencyLabel = ({ frequencyValue, frequencyUnit }: Pick<TimelineItemFragment, "frequencyValue" | "frequencyUnit">) => {
  if (!frequencyValue || !frequencyUnit) return null
  return frequencyValue === 1 ? `Every ${frequencyUnit}` : `Every ${frequencyValue} ${frequencyUnit}`
}

export const statusOf = (item: Pick<TimelineItemFragment, "nextDueAt">): TimelineStatus => {
  const due = toDate(item.nextDueAt)
  return due ? urgencyOf(due) : "unscheduled"
}

export const dueLabel = (item: Pick<TimelineItemFragment, "nextDueAt" | "lastCompletedAt">) => {
  const due = toDate(item.nextDueAt)
  if (!due) return item.lastCompletedAt ? "No repeat set" : "Not started"
  const days = daysFromToday(due)
  if (days < 0) return `Overdue · ${relativeDay(due)}`
  if (days === 0) return "Due today"
  return `Due ${relativeDay(due)}`
}

/** Soonest first; unscheduled items last. */
export const byDueDate = (a: Pick<TimelineItemFragment, "nextDueAt">, b: Pick<TimelineItemFragment, "nextDueAt">) => {
  const da = toDate(a.nextDueAt)?.getTime() ?? Infinity
  const db = toDate(b.nextDueAt)?.getTime() ?? Infinity
  return da - db
}

/** The date one repeat interval before `date`, or null without a frequency. */
const intervalBefore = (date: Date, { frequencyValue, frequencyUnit }: Pick<TimelineItemFragment, "frequencyValue" | "frequencyUnit">) => {
  if (!frequencyValue || !frequencyUnit) return null
  const before = new Date(date)
  // The API sends the unit formatted for display ("day" or "days"), so match on the stem
  if (frequencyUnit.startsWith("day")) before.setDate(before.getDate() - frequencyValue)
  else if (frequencyUnit.startsWith("week")) before.setDate(before.getDate() - 7 * frequencyValue)
  else if (frequencyUnit.startsWith("month")) before.setMonth(before.getMonth() - frequencyValue)
  else return null
  return before
}

/**
 * Dynamic item colors: where an item sits in its repeat cycle, from 0 (calm) to 1 (urgent).
 * `delta % frequency + (overdue ? 1 : 0)`, divided by the frequency, where delta is the days
 * until due (or the days overdue) and frequency is the repeat interval in days. A weekly item
 * 9 days overdue is 9 % 7 + 1 = 3, so 3/7. Null when the item has no due date or frequency.
 */
export const cycleFraction = (item: Pick<TimelineItemFragment, "nextDueAt" | "frequencyValue" | "frequencyUnit">) => {
  const due = toDate(item.nextDueAt)
  const start = due && intervalBefore(due, item)
  if (!due || !start) return null

  // In calendar days, so a monthly item uses the length of the month it's in
  const frequency = Math.round((startOfDay(due).getTime() - startOfDay(start).getTime()) / DAY_MS)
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
