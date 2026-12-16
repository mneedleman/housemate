import type { Colors } from "@/lib/theme"
import type { TimelineItemFragment } from "@/__generated__/types"
import { DAY_MS, daysFromToday, relativeDay, startOfDay, timeOfDay, toDate, type Urgency, urgencyOf } from "@/utils/dateUtils"

export type TimelineStatus = Urgency | "unscheduled"

/** A task is "due soon" (amber) from this many days before its due date through the due date itself. */
export const SOON_DAYS = 0.1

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

/** The date one repeat interval before `date`, or null for a one-off. */
const intervalBefore = (date: Date, { schedule }: Pick<TimelineItemFragment, "schedule">) => {
  if (!schedule) return null
  const before = new Date(date)
  const { every, unit } = schedule
  if (unit === "days") before.setDate(before.getDate() - every)
  else if (unit === "weeks") before.setDate(before.getDate() - 7 * every)
  else if (unit === "months") before.setMonth(before.getMonth() - every)
  else if (unit === "years") before.setFullYear(before.getFullYear() - every)
  else return null
  return before
}

/** The repeat interval in calendar days (so a monthly item uses its month's length), or null. */
const frequencyDays = (due: Date, item: Pick<TimelineItemFragment, "schedule">) => {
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
export const statusIntensity = (item: Pick<TimelineItemFragment, "nextDueAt" | "schedule"> & Partial<Pick<TimelineItemFragment, "dueTime">>) => {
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

// The bar color and its pale end (see lib/theme.ts)
const STATUS_COLOR: Partial<Record<TimelineStatus, [keyof Colors, keyof Colors]>> = {
  overdue: ["statusOverdue", "dangerSoft"],
  soon: ["statusSoon", "warnSoft"],
}

// How far "later" items lean toward amber at their soonest. Past about 45% it starts to read as
// yellow, so this stays below that.
const LATER_MAX_WARN = 0.8

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** `a` mixed into `b`, `amount` (0–1) of the way: the web uses CSS color-mix, which React Native lacks */
const mix = (a: string, b: string, amount: number) => {
  const [ca, cb] = [channels(a), channels(b)]
  return `#${ca.map((v, i) => Math.round(v * amount + cb[i] * (1 - amount)).toString(16).padStart(2, "0")).join("")}`
}

/**
 * The bar color for a status at an intensity from 0 to 1.
 * - later: green when furthest away, turning a more yellowish green as it gets closer
 * - soon and overdue: the status's pale "soft" variant (0) up to the full color (1)
 */
export const statusShade = (status: TimelineStatus, intensity: number, colors: Colors) => {
  const t = clamp01(intensity)
  if (status === "later") return mix(colors.statusSoon, colors.statusLater, LATER_MAX_WARN * t)
  const pair = STATUS_COLOR[status]
  if (!pair) return undefined
  const [color, pale] = pair
  return mix(colors[color], colors[pale], 0.3 + 0.7 * t)
}
