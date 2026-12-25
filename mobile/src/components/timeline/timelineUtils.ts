import type { Colors } from "@/lib/theme"
import type { TimelineItemFragment } from "@/__generated__/types"
import { daysFromToday, relativeDay, toDate, type Urgency, urgencyOf } from "@/utils/dateUtils"

/** Urgency, with tasks due today split out of "soon" */
export type TimelineStatus = Urgency | "today" | "unscheduled"

/** A task is "due soon" (amber) from this many days before its due date until the day before. */
export const SOON_DAYS = 2

/** A task is overdue from the day after it's due. */
export const statusOf = (item: Pick<TimelineItemFragment, "nextDueAt">): TimelineStatus => {
  const due = toDate(item.nextDueAt)
  if (!due) return "unscheduled"
  return daysFromToday(due) === 0 ? "today" : urgencyOf(due, SOON_DAYS)
}

export const dueLabel = (item: Pick<TimelineItemFragment, "nextDueAt" | "lastCompletedAt"> & Partial<Pick<TimelineItemFragment, "oneOff">>) => {
  const due = toDate(item.nextDueAt)
  // A one-off without a date is just waiting to be done (once done, it's off the timeline)
  if (!due) return item.oneOff ? "No due date" : item.lastCompletedAt ? "No repeat set" : "Not started"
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

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1)

// Dynamic item colors: how many days the shading spans on either side of the "soon" window
/** A "later" item is at its greenest this many days or more before it's due. */
const LATER_SPAN_DAYS = 14
/** An overdue item reaches its full red this many days after it was due. */
const OVERDUE_SPAN_DAYS = 7

/**
 * Dynamic item colors: how far an item is through its status, from 0 to 1 (see statusShade),
 * from the number of days until it's due. The status (and so the color) is the same as without
 * dynamic colors; this only sets the shade.
 * - later: from LATER_SPAN_DAYS or more out (0) to the day before it turns due soon (1)
 * - soon: from SOON_DAYS out (0) toward due today (1)
 * - today: 1
 * - overdue: from 1 day overdue (0) to OVERDUE_SPAN_DAYS overdue (1)
 * Null when unscheduled.
 */
export const statusIntensity = (item: Pick<TimelineItemFragment, "nextDueAt">) => {
  const due = toDate(item.nextDueAt)
  if (!due) return null
  const days = daysFromToday(due)
  if (days < 0) return clamp01((-days - 1) / (OVERDUE_SPAN_DAYS - 1))
  if (days <= SOON_DAYS) return clamp01((SOON_DAYS - days) / SOON_DAYS)
  // Days left out of the stretch before it turns "soon"
  return clamp01((LATER_SPAN_DAYS - days) / (LATER_SPAN_DAYS - SOON_DAYS - 1))
}

// The bar color and its pale end (see lib/theme.ts)
const STATUS_COLOR: Partial<Record<TimelineStatus, [keyof Colors, keyof Colors]>> = {
  overdue: ["statusOverdue", "dangerSoft"],
  today: ["statusSoon", "warnSoft"],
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
 * - soon, today and overdue: the status's pale "soft" variant (0) up to the full color (1)
 */
export const statusShade = (status: TimelineStatus, intensity: number, colors: Colors) => {
  const t = clamp01(intensity)
  if (status === "later") return mix(colors.statusSoon, colors.statusLater, LATER_MAX_WARN * t)
  const pair = STATUS_COLOR[status]
  if (!pair) return undefined
  const [color, pale] = pair
  return mix(colors[color], colors[pale], 0.3 + 0.7 * t)
}
