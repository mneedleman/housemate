import type { TimelineItemFragment } from "src/__generated__/types"
import { DAY_MS, daysFromToday, relativeDay, startOfDay, timeOfDay, toDate, type Urgency, urgencyOf, weekdayName } from "src/utils/dateUtils"

export type TimelineStatus = Urgency | "unscheduled"

/** A task is "due soon" (amber) from this many days before its due date through the due date itself. */
export const SOON_DAYS = 0.1

/** The chosen days, shortest way: "weekday", "Mon, Wed" … */
const daysLabel = (days: number[]) => {
  const key = [...days].sort().join()
  if (key === "0,1,2,3,4,5,6") return "day"
  if (key === "1,2,3,4,5") return "weekday"
  if (key === "0,6") return "weekend"
  // Monday first reads more naturally in a list
  return [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((day) => weekdayName(day)).join(", ")
}

export const ONE_OFF_LABEL = "One-off"

export const frequencyLabel = ({ frequencyValue, frequencyUnit, repeatDays }: Pick<TimelineItemFragment, "frequencyValue" | "frequencyUnit"> & Partial<Pick<TimelineItemFragment, "repeatDays">>) => {
  // The API formats a one-off's unit as "Never" (it has no value)
  if (frequencyUnit === "Never") return ONE_OFF_LABEL
  if (!frequencyValue || !frequencyUnit) return null
  if (repeatDays?.length) {
    return frequencyValue === 1 ? `Every ${daysLabel(repeatDays)}` : `Every ${frequencyValue} weeks on ${daysLabel(repeatDays)}`
  }
  return frequencyValue === 1 ? `Every ${frequencyUnit}` : `Every ${frequencyValue} ${frequencyUnit}`
}

/** With a due time, a task is late as soon as that time passes; without one, from the next day. */
const isLate = (due: Date, dueTime?: string | null) => !!dueTime && due.getTime() < Date.now()

export const statusOf = (item: Pick<TimelineItemFragment, "nextDueAt"> & Partial<Pick<TimelineItemFragment, "dueTime">>): TimelineStatus => {
  const due = toDate(item.nextDueAt)
  if (!due) return "unscheduled"
  return isLate(due, item.dueTime) ? "overdue" : urgencyOf(due, SOON_DAYS)
}

export const dueLabel = (item: Pick<TimelineItemFragment, "nextDueAt" | "lastCompletedAt"> & Partial<Pick<TimelineItemFragment, "dueTime" | "oneOff">>) => {
  const due = toDate(item.nextDueAt)
  // A one-off without a date is just waiting to be done (once done, it's off the timeline)
  if (!due) return item.oneOff ? "No due date" : item.lastCompletedAt ? "No repeat set" : "Not started"
  const days = daysFromToday(due)
  // The time is worth saying while it's close: "today at 6:30 PM"
  const time = item.dueTime && Math.abs(days) <= 1 ? ` at ${timeOfDay(due)}` : ""
  if (days < 0 || isLate(due, item.dueTime)) return `Overdue · ${relativeDay(due)}${time}`
  if (days === 0) return `Due today${time}`
  return `Due ${relativeDay(due)}${time}`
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
  else if (frequencyUnit.startsWith("year")) before.setFullYear(before.getFullYear() - frequencyValue)
  else return null
  return before
}

/** The repeat interval in calendar days (so a monthly item uses its month's length), or null. */
const frequencyDays = (due: Date, item: Pick<TimelineItemFragment, "frequencyValue" | "frequencyUnit">) => {
  const start = intervalBefore(due, item)
  if (!start) return null
  const days = Math.round((startOfDay(due).getTime() - startOfDay(start).getTime()) / DAY_MS)
  return days > 0 ? days : null
}

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1)

/**
 * Dynamic item colors: how far an item is through its status, from 0 to 1 (see statusShade).
 * The status (and so the color) is the same as without dynamic colors; this only sets the shade.
 * - later: from just done (0) to about to become due soon (1)
 * - soon: from SOON_DAYS out (0) to due today (1)
 * - overdue: from 1 day overdue (0) to a whole repeat overdue (1)
 * Null when the status has no range to shade: unscheduled, or no repeat for later/overdue.
 */
export const statusIntensity = (item: Pick<TimelineItemFragment, "nextDueAt" | "frequencyValue" | "frequencyUnit"> & Partial<Pick<TimelineItemFragment, "dueTime">>) => {
  const due = toDate(item.nextDueAt)
  if (!due) return null
  const days = daysFromToday(due)
  // Late today, past its due time: only just overdue
  if (days === 0 && isLate(due, item.dueTime)) return 0
  if (days >= 0 && days <= SOON_DAYS) return clamp01((SOON_DAYS - days) / SOON_DAYS)

  const frequency = frequencyDays(due, item)
  if (!frequency) return null
  if (days < 0) return clamp01((-days - 1) / Math.max(frequency - 1, 1))
  // Days left out of the stretch before it turns "soon"
  const laterSpan = frequency - SOON_DAYS - 1
  return laterSpan > 0 ? clamp01(1 - (days - SOON_DAYS - 1) / laterSpan) : 1
}

// The bar color and its pale end (see index.css)
const STATUS_COLOR: Partial<Record<TimelineStatus, [string, string]>> = {
  overdue: ["status-overdue", "danger-soft"],
  soon: ["status-soon", "warn-soft"],
}

// How far "later" items lean toward amber at their soonest. Mixed in OKLCH, the hue turns from the
// teal through green; past about 45% it starts to read as yellow, so this stays below that.
const LATER_MAX_WARN = 80

/**
 * The bar color for a status at an intensity from 0 to 1.
 * - later: green when furthest away, turning a more yellowish green as it gets closer
 * - soon and overdue: the status's pale "soft" variant (0) up to the full color (1)
 */
export const statusShade = (status: TimelineStatus, intensity: number) => {
  const t = clamp01(intensity)
  if (status === "later") {
    return `color-mix(in oklch, var(--color-status-soon) ${Math.round(LATER_MAX_WARN * t)}%, var(--color-status-later))`
  }
  const colors = STATUS_COLOR[status]
  if (!colors) return undefined
  const [color, pale] = colors
  return `color-mix(in oklab, var(--color-${color}) ${Math.round(30 + 70 * t)}%, var(--color-${pale}))`
}
