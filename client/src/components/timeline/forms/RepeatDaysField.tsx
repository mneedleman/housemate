import { useController } from "react-hook-form"
import { cn } from "src/utils/cn"
import { WEEKDAYS, weekdayName } from "src/utils/dateUtils"

// Monday first, as most calendars here show it
const ORDER = [...WEEKDAYS.slice(1), WEEKDAYS[0]]

/**
 * For weekly tasks: the days of the week it's due on (0 = Sunday … 6 = Saturday). None chosen,
 * it's due a week after each time it's done, as before.
 */
const RepeatDaysField = () => {
  const { field } = useController({ name: "repeatDays" })
  const selected: number[] = field.value ?? []

  const toggle = (day: number) =>
    field.onChange(selected.includes(day) ? selected.filter((d) => d !== day) : [...selected, day].sort())

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">On</legend>
      <div className="grid grid-cols-7 gap-1.5">
        {ORDER.map((day) => {
          const on = selected.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={weekdayName(day, "long")}
              onClick={() => toggle(day)}
              className={cn(
                "h-10 rounded-xl border text-xs font-medium transition-colors",
                on ? "border-accent bg-accent text-accent-ink" : "border-line bg-raised/60 text-muted hover:border-muted/40 hover:text-ink",
              )}
            >
              {weekdayName(day)}
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {selected.length
          ? "Due on each of these days."
          : "Optional. Pick days to have it due on them; otherwise it's due a week after it's done."}
      </p>
    </fieldset>
  )
}

export default RepeatDaysField
