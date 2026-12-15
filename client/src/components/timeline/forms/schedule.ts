import type { ScheduleFragment, ScheduleInput, ScheduleUnitEnum } from "src/__generated__/types"

/**
 * What the task form holds for how a task repeats: a schedule as the API takes it, or null for a
 * one-off. `setDays` is only for the form: "On set days" is chosen, so at least one is needed
 * (with none, it would quietly be "after it's done"). It isn't sent.
 */
export type ScheduleValue = ScheduleInput & { setDays?: boolean }

export const UNITS: { value: ScheduleUnitEnum, one: string, many: string }[] = [
  { value: "days", one: "day", many: "days" },
  { value: "weeks", one: "week", many: "weeks" },
  { value: "months", one: "month", many: "months" },
  { value: "years", one: "year", many: "years" },
]

export const MAX_DATES = 12

/** Weeks of the month as the API numbers them: 1 to 4, and -1 for the last */
export const WEEKS_OF_MONTH = [
  { value: 1, label: "First" },
  { value: 2, label: "Second" },
  { value: 3, label: "Third" },
  { value: 4, label: "Fourth" },
  { value: -1, label: "Last" },
]

export const DEFAULT_SCHEDULE: ScheduleValue = { every: 1, unit: "weeks" }

/** A saved schedule as the form holds it */
export const toScheduleValue = (schedule: ScheduleFragment | null | undefined): ScheduleValue | null =>
  schedule
    ? withoutEmpty({
      every: schedule.every,
      unit: schedule.unit,
      weekdays: schedule.weekdays,
      days: schedule.days,
      weekdaysOfMonth: schedule.weekdaysOfMonth.map(({ week, weekday }) => ({ week, weekday })),
      dates: schedule.dates,
    })
    : null

/** As the API takes it: only the set days it has */
export const toScheduleInput = (value: ScheduleValue | null | undefined): ScheduleInput | null => {
  if (!value) return null
  return withoutEmpty({ every: value.every, unit: value.unit, weekdays: value.weekdays, days: value.days, weekdaysOfMonth: value.weekdaysOfMonth, dates: value.dates })
}

const withoutEmpty = (input: ScheduleInput): ScheduleInput => {
  const out: ScheduleInput = { every: input.every, unit: input.unit }
  if (input.weekdays?.length) out.weekdays = [...input.weekdays].sort((a, b) => a - b)
  if (input.days?.length) out.days = [...input.days].sort((a, b) => (a === -1 ? 32 : a) - (b === -1 ? 32 : b))
  if (input.weekdaysOfMonth?.length) out.weekdaysOfMonth = input.weekdaysOfMonth.map(({ week, weekday }) => ({ week, weekday }))
  if (input.dates?.length) out.dates = [...input.dates].sort()
  return out
}

export const hasSetDays = (value: ScheduleInput | null | undefined) =>
  !!value && [value.weekdays, value.days, value.weekdaysOfMonth, value.dates].some((list) => !!list?.length)

/** Whether two schedules (or one-offs) are the same */
export const sameSchedule = (a: ScheduleValue | null | undefined, b: ScheduleValue | null | undefined) =>
  JSON.stringify(toScheduleInput(a)) === JSON.stringify(toScheduleInput(b))

/** What's wrong with it, for the form's validation, or true */
export const scheduleProblem = (value: ScheduleValue | null | undefined): string | true => {
  if (!value) return true
  if (!Number.isInteger(value.every) || value.every < 1) return "Repeat every 1 or more"
  if (value.setDays && !hasSetDays(value)) return value.unit === "years" ? "Add a date" : "Pick at least one day"
  if ((value.dates?.length ?? 0) > MAX_DATES) return `Pick ${MAX_DATES} dates at most`
  return true
}

/** "04-10" for a date */
export const monthDay = (date: Date) =>
  `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

/** Which week of the month a date is in: 1 to 4, or -1 for a fifth (the last) */
export const weekOfMonth = (date: Date) => {
  const week = Math.ceil(date.getDate() / 7)
  return week > 4 ? -1 : week
}

/** Set days to start from when they're first chosen: the due date's own weekday, day or date */
export const setDaysFor = (unit: ScheduleUnitEnum, date: Date, inMonth: "days" | "weekdays" = "days"): Partial<ScheduleInput> => {
  switch (unit) {
    case "weeks": return { weekdays: [date.getDay()] }
    case "months":
      return inMonth === "days" ? { days: [date.getDate()] } : { weekdaysOfMonth: [{ week: weekOfMonth(date), weekday: date.getDay() }] }
    case "years": return { dates: [monthDay(date)] }
    default: return {}
  }
}

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long" })

/** "April", for months 1 to 12 */
export const monthName = (month: number) => monthFormat.format(new Date(2000, month - 1, 1))

/** Days a month can have, February 29 included */
export const daysInMonth = (month: number) => new Date(2000, month, 0).getDate()

/** 1 → "1st", 22 → "22nd" */
export const ordinal = (day: number) => {
  const tens = day % 100
  if (tens >= 11 && tens <= 13) return `${day}th`
  return `${day}${{ 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th"}`
}
