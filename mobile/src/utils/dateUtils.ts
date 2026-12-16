const pad = (n: number) => `${n}`.padStart(2, "0")

export const DAY_MS = 24 * 60 * 60 * 1000

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

export const toDate = (value: string | Date | null | undefined) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Whole calendar days from today to `date` (negative = in the past). */
export const daysFromToday = (date: Date) =>
  Math.round((startOfDay(date).getTime() - startOfDay(new Date()).getTime()) / DAY_MS)

type RelativeUnit = "day" | "week" | "month"

// Hermes may not ship Intl.RelativeTimeFormat; this covers the same phrases in English
const englishRelative = (value: number, unit: RelativeUnit) => {
  if (unit === "day" && value === 0) return "today"
  if (unit === "day" && value === 1) return "tomorrow"
  if (unit === "day" && value === -1) return "yesterday"
  if (value === 0) return `this ${unit}`
  if (value === 1) return `next ${unit}`
  if (value === -1) return `last ${unit}`
  const amount = `${Math.abs(value)} ${unit}s`
  return value > 0 ? `in ${amount}` : `${amount} ago`
}

const relative = typeof Intl.RelativeTimeFormat === "function"
  ? new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
  : { format: englishRelative }

/** "today", "tomorrow", "in 3 days", "2 weeks ago" … */
export const relativeDay = (date: Date) => {
  const days = daysFromToday(date)
  if (Math.abs(days) < 7) return relative.format(days, "day")
  if (Math.abs(days) < 30) return relative.format(Math.round(days / 7), "week")
  return relative.format(Math.round(days / 30), "month")
}

export const shortDate = (date: Date) =>
  date.toLocaleDateString(undefined, { month: "short", day: "numeric" })

/** "6:30 PM" (or "18:30", by locale) */
export const timeOfDay = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })

/** This device's time zone, such as "Europe/London" */
export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Days of the week as the API numbers them: 0 = Sunday … 6 = Saturday */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

// 4 January 2026 was a Sunday
const weekdayFormats = {
  short: new Intl.DateTimeFormat(undefined, { weekday: "short" }),
  long: new Intl.DateTimeFormat(undefined, { weekday: "long" }),
}

/** "Mon" (or "Monday") for a day of the week, 0 = Sunday */
export const weekdayName = (day: number, style: keyof typeof weekdayFormats = "short") =>
  weekdayFormats[style].format(new Date(2026, 0, 4 + day))

export type Urgency = "overdue" | "soon" | "later"

export const urgencyOf = (date: Date, soonWithinDays = 2): Urgency => {
  const days = daysFromToday(date)
  if (days < 0) return "overdue"
  if (days <= soonWithinDays) return "soon"
  return "later"
}

/** ISO timestamp → "YYYY-MM-DD" (local) for a date value. */
export const toDateInput = (value: string | Date | null | undefined) => {
  const date = toDate(value)
  if (!date) return undefined
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-")
}

/** "YYYY-MM-DD" from a date input → ISO timestamp at local midnight (what ISO8601DateTime expects). */
export const fromDateInput = (value: string | null | undefined) => {
  if (!value) return undefined
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

