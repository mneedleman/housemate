import { useQuery } from "@apollo/client/react"
import { ChevronDownIcon, Cross2Icon, PlusIcon } from "@radix-ui/react-icons"
import { useId, useState } from "react"
import { useController, useWatch } from "react-hook-form"
import { ScheduleLabelDocument, SchedulePresetsDocument, type ScheduleUnitEnum } from "src/__generated__/types"
import { fieldClass, labelClass } from "src/components/forms/fieldStyles"
import Error from "src/components/forms/Error"
import { IconButton } from "src/components/ui/Button"
import { cn } from "src/utils/cn"
import { toDateInput, WEEKDAYS, weekdayName } from "src/utils/dateUtils"
import {
  DEFAULT_SCHEDULE, MAX_DATES, UNITS, WEEKS_OF_MONTH, daysInMonth, hasSetDays, monthName, ordinal, sameSchedule,
  scheduleProblem, setDaysFor, toScheduleInput, toScheduleValue, type ScheduleValue,
} from "./schedule"

// Monday first, as most calendars here show it
const WEEK_ORDER = [...WEEKDAYS.slice(1), WEEKDAYS[0]]
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const pad = (n: number) => String(n).padStart(2, "0")

const chipClass = (on: boolean) => cn(
  "h-10 rounded-xl border text-xs font-medium transition-colors",
  on ? "border-accent bg-accent text-accent-ink" : "border-line bg-raised/60 text-muted hover:border-muted/40 hover:text-ink",
)

const Select = ({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <div className={cn("relative", className)}>
    <select {...props} className={cn(fieldClass, "appearance-none pr-9")} />
    <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
  </div>
)

/** The date a task is due on, from the form's "Next due" (or today), for presets and first set days */
const useDueDate = () => {
  const nextDue: string | undefined = useWatch({ name: "nextDueAt" })
  const day = nextDue || toDateInput(new Date())!
  return { day, date: new Date(`${day}T00:00:00`) }
}

/**
 * How a task repeats: a row saying so ("Monthly on the second Monday"), which opens in place to
 * choose. Presets come from the due date (every week on its weekday, monthly on its day, …), and
 * "Custom" edits any schedule: after it's done, or on set days. The form holds a ScheduleValue, or
 * null for a one-off. The wording comes from the API, so it reads the same as the task's badge.
 */
const ScheduleField = () => {
  const labelId = useId()
  const { field, fieldState } = useController({ name: "schedule", rules: { validate: scheduleProblem } })
  const value: ScheduleValue | null = field.value ?? null
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const { day, date } = useDueDate()

  const { data: presetData } = useQuery(SchedulePresetsDocument, { variables: { date: day }, skip: !open })
  const presets = presetData?.schedulePresets ?? []
  const input = toScheduleInput(value)
  const valid = scheduleProblem(value) === true
  const { data: labelData, previousData } = useQuery(ScheduleLabelDocument, {
    variables: { schedule: input! },
    skip: !input || !valid,
  })
  const label = !value ? "One-off" : valid ? (labelData ?? previousData)?.scheduleLabel ?? "…" : "Not finished"

  const matching = presets.find((preset) => sameSchedule(toScheduleValue(preset.schedule), value))
  const showCustom = custom || (open && presets.length > 0 && !matching)

  const choose = (next: ScheduleValue | null) => {
    field.onChange(next)
    setCustom(false)
    setOpen(false)
  }

  return (
    <div>
      <p id={labelId} className={labelClass}>Repeats</p>
      <button
        type="button"
        aria-expanded={open}
        aria-describedby={labelId}
        onClick={() => setOpen(!open)}
        className={cn(fieldClass, "flex items-center justify-between gap-3 text-left")}
      >
        <span className="truncate">{label}</span>
        <ChevronDownIcon className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-2 flex flex-col gap-3 rounded-xl border border-line bg-raised/30 p-3">
          <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-1">
            {presets.map((preset) => {
              const presetValue = toScheduleValue(preset.schedule)
              const on = !showCustom && sameSchedule(presetValue, value)
              return (
                <PresetOption key={preset.label} on={on} onClick={() => choose(presetValue)}>{preset.label}</PresetOption>
              )
            })}
            <PresetOption on={showCustom} onClick={() => { setCustom(true); if (!value) field.onChange(DEFAULT_SCHEDULE) }}>
              Custom…
            </PresetOption>
          </div>

          {showCustom && value && (
            <CustomSchedule value={value} onChange={field.onChange} date={date} onDone={() => valid && setOpen(false)} />
          )}
        </div>
      )}
      <Error errorField={fieldState.error} />
    </div>
  )
}

const PresetOption = ({ on, onClick, children }: { on: boolean, onClick: () => void, children: React.ReactNode }) => (
  <button
    type="button"
    role="radio"
    aria-checked={on}
    onClick={onClick}
    className={cn(
      "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors",
      on ? "bg-accent-soft/60 font-medium text-ink" : "text-ink hover:bg-raised",
    )}
  >
    <span className={cn("h-4 w-4 shrink-0 rounded-full border", on ? "border-[5px] border-accent" : "border-line")} />
    {children}
  </button>
)

type EditorProps = { value: ScheduleValue, onChange: (value: ScheduleValue) => void, date: Date }

/** Any schedule: every [n] [unit], after it's done or on set days */
const CustomSchedule = ({ value, onChange, date, onDone }: EditorProps & { onDone: () => void }) => {
  const setDays = !!value.setDays || hasSetDays(value)
  const canHaveSetDays = value.unit !== "days"
  const unit = UNITS.find((u) => u.value === value.unit) ?? UNITS[1]

  const setUnit = (next: ScheduleUnitEnum) =>
    onChange({ every: value.every, unit: next, ...(setDays && next !== "days" ? { setDays: true, ...setDaysFor(next, date) } : {}) })

  const setMode = (onSet: boolean) =>
    onChange(onSet ? { every: value.every, unit: value.unit, setDays: true, ...setDaysFor(value.unit, date) } : { every: value.every, unit: value.unit })

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <div className="grid grid-cols-[auto_5rem_1fr] items-center gap-2">
        <span className="text-sm">Every</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          aria-label="How many"
          className={fieldClass}
          value={Number.isNaN(value.every) ? "" : value.every}
          onChange={(e) => onChange({ ...value, every: e.target.valueAsNumber })}
        />
        <Select aria-label="Days, weeks, months or years" value={value.unit} onChange={(e) => setUnit(e.target.value as ScheduleUnitEnum)}>
          {UNITS.map((u) => <option key={u.value} value={u.value}>{value.every === 1 ? u.one : u.many}</option>)}
        </Select>
      </div>

      {canHaveSetDays && (
        <div role="radiogroup" aria-label="When it's due" className="grid grid-cols-2 gap-1 rounded-xl bg-raised/60 p-1">
          {[{ on: false, text: "After it's done" }, { on: true, text: "On set days" }].map((option) => (
            <button
              key={option.text}
              type="button"
              role="radio"
              aria-checked={setDays === option.on}
              onClick={() => setMode(option.on)}
              className={cn("h-9 rounded-lg text-sm transition-colors", setDays === option.on ? "bg-surface font-medium text-ink shadow-card" : "text-muted hover:text-ink")}
            >
              {option.text}
            </button>
          ))}
        </div>
      )}

      {!setDays && (
        <p className="text-xs text-muted">
          Due {value.every === 1 ? `a ${unit.one}` : `${value.every} ${unit.many}`} after each time it's done, so doing it late moves it later.
        </p>
      )}
      {setDays && value.unit === "weeks" && <WeekdayPicker value={value} onChange={onChange} />}
      {setDays && value.unit === "months" && <MonthPicker value={value} onChange={onChange} date={date} />}
      {setDays && value.unit === "years" && <DatesPicker value={value} onChange={onChange} date={date} />}

      <button type="button" onClick={onDone} className="self-end text-sm font-medium text-accent hover:underline">Done</button>
    </div>
  )
}

const toggle = <T,>(list: T[] | null | undefined, item: T) =>
  (list ?? []).includes(item) ? (list ?? []).filter((other) => other !== item) : [...(list ?? []), item]

const WeekdayPicker = ({ value, onChange }: Omit<EditorProps, "date">) => (
  <div className="grid grid-cols-7 gap-1.5">
    {WEEK_ORDER.map((day) => {
      const on = !!value.weekdays?.includes(day)
      return (
        <button key={day} type="button" aria-pressed={on} aria-label={weekdayName(day, "long")}
          onClick={() => onChange({ ...value, weekdays: toggle(value.weekdays, day) })} className={chipClass(on)}>
          {weekdayName(day)}
        </button>
      )
    })}
  </div>
)

/** Days of the month (and "Last day"), or weekdays in the month ("On the second Monday") */
const MonthPicker = ({ value, onChange, date }: EditorProps) => {
  const byWeekday = !!value.weekdaysOfMonth?.length
  const base = { every: value.every, unit: value.unit, setDays: true }
  const late = value.days?.some((day) => day >= 29)

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" className="flex gap-4 border-b border-line text-sm">
        {[{ weekdays: false, text: "On days" }, { weekdays: true, text: "On the…" }].map((tab) => (
          <button
            key={tab.text}
            type="button"
            role="tab"
            aria-selected={byWeekday === tab.weekdays}
            onClick={() => byWeekday !== tab.weekdays && onChange({ ...base, ...setDaysFor("months", date, tab.weekdays ? "weekdays" : "days") })}
            className={cn("-mb-px border-b-2 pb-2", byWeekday === tab.weekdays ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink")}
          >
            {tab.text}
          </button>
        ))}
      </div>

      {!byWeekday ? (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
              const on = !!value.days?.includes(day)
              return (
                <button key={day} type="button" aria-pressed={on} aria-label={`The ${ordinal(day)}`}
                  onClick={() => onChange({ ...base, days: toggle(value.days, day) })} className={chipClass(on)}>
                  {day}
                </button>
              )
            })}
          </div>
          <button type="button" aria-pressed={!!value.days?.includes(-1)}
            onClick={() => onChange({ ...base, days: toggle(value.days, -1) })} className={chipClass(!!value.days?.includes(-1))}>
            Last day
          </button>
          {late && <p className="text-xs text-muted">In shorter months, it's due on the last day.</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {value.weekdaysOfMonth!.map((pair, index) => {
            const update = (changes: Partial<typeof pair>) =>
              onChange({ ...base, weekdaysOfMonth: value.weekdaysOfMonth!.map((other, i) => (i === index ? { ...other, ...changes } : other)) })
            return (
              <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <Select aria-label="Which week" value={pair.week} onChange={(e) => update({ week: Number(e.target.value) })}>
                  {WEEKS_OF_MONTH.map((week) => <option key={week.value} value={week.value}>{week.label}</option>)}
                </Select>
                <Select aria-label="Weekday" value={pair.weekday} onChange={(e) => update({ weekday: Number(e.target.value) })}>
                  {WEEK_ORDER.map((day) => <option key={day} value={day}>{weekdayName(day, "long")}</option>)}
                </Select>
                <IconButton label="Remove" disabled={value.weekdaysOfMonth!.length < 2}
                  onClick={() => onChange({ ...base, weekdaysOfMonth: value.weekdaysOfMonth!.filter((_, i) => i !== index) })}>
                  <Cross2Icon className="h-4 w-4" />
                </IconButton>
              </div>
            )
          })}
          <AddButton onClick={() => onChange({ ...base, weekdaysOfMonth: [...value.weekdaysOfMonth!, { week: 1, weekday: date.getDay() }] })}>
            Add another
          </AddButton>
        </div>
      )}
    </div>
  )
}

/** Up to 12 dates a year, each a month and a day */
const DatesPicker = ({ value, onChange, date }: EditorProps) => {
  const dates = value.dates ?? []
  const base = { every: value.every, unit: value.unit, setDays: true }
  // A new date falls on the due date's day, in the first month from it that hasn't got one yet
  const nextDate = () => {
    const used = new Set(dates.map((entry) => Number(entry.split("-")[0])))
    const month = MONTHS.map((m) => ((date.getMonth() + m - 1) % 12) + 1).find((m) => !used.has(m)) ?? date.getMonth() + 1
    return `${pad(month)}-${pad(Math.min(date.getDate(), daysInMonth(month)))}`
  }
  const setDate = (index: number, month: number, day: number) =>
    onChange({ ...base, dates: dates.map((other, i) => (i === index ? `${pad(month)}-${pad(Math.min(day, daysInMonth(month)))}` : other)) })

  return (
    <div className="flex flex-col gap-2">
      {dates.map((entry, index) => {
        const [month, day] = entry.split("-").map(Number)
        return (
          <div key={index} className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-2">
            <Select aria-label="Month" value={month} onChange={(e) => setDate(index, Number(e.target.value), day)}>
              {MONTHS.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
            </Select>
            <Select aria-label="Day" value={day} onChange={(e) => setDate(index, month, Number(e.target.value))}>
              {Array.from({ length: daysInMonth(month) }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
            <IconButton label="Remove" disabled={dates.length < 2}
              onClick={() => onChange({ ...base, dates: dates.filter((_, i) => i !== index) })}>
              <Cross2Icon className="h-4 w-4" />
            </IconButton>
          </div>
        )
      })}
      {dates.length < MAX_DATES && (
        <AddButton onClick={() => onChange({ ...base, dates: [...dates, nextDate()] })}>
          Add a date
        </AddButton>
      )}
      {dates.some((entry) => entry === "02-29") && <p className="text-xs text-muted">In other years, February 29 is due on the 28th.</p>}
    </div>
  )
}

const AddButton = ({ onClick, children }: { onClick: () => void, children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="flex items-center gap-1.5 self-start text-sm font-medium text-accent hover:underline">
    <PlusIcon className="h-4 w-4" />
    {children}
  </button>
)

export default ScheduleField
