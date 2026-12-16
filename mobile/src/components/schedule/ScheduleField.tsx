import { useQuery } from "@apollo/client/react"
import { type ReactNode, useState } from "react"
import { useController, useFormContext, useWatch } from "react-hook-form"
import { Pressable, Text, TextInput, View } from "react-native"
import { ScheduleLabelDocument, SchedulePresetsDocument, type ScheduleUnitEnum } from "@/__generated__/types"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { toDateInput, WEEKDAYS, weekdayName } from "@/utils/dateUtils"
import FieldError from "../forms/FieldError"
import { useFieldStyles } from "../forms/fieldStyles"
import Select from "../forms/Select"
import { IconButton } from "../ui/Button"
import Icon from "../ui/Icon"
import {
  DEFAULT_SCHEDULE, MAX_DATES, UNITS, WEEKS_OF_MONTH, daysInMonth, hasSetDays, monthName, ordinal, sameSchedule,
  scheduleProblem, setDaysFor, toScheduleInput, toScheduleValue, type ScheduleValue,
} from "./schedule"

// Monday first, as most calendars here show it
const WEEK_ORDER = [...WEEKDAYS.slice(1), WEEKDAYS[0]]
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const pad = (n: number) => String(n).padStart(2, "0")

/** The date a task is due on, from the form's "Next due" (or today), for presets and first set days */
const useDueDate = () => {
  const nextDue: string | undefined = useWatch({ name: "nextDueAt" })
  const day = nextDue || toDateInput(new Date())!
  return { day, date: new Date(`${day}T00:00:00`) }
}

/**
 * How a task repeats, as on the web (client/src/components/timeline/forms/ScheduleField.tsx): a row
 * saying so ("Monthly on the second Monday"), which opens in place to choose. Presets come from the
 * due date, and "Custom" edits any schedule. The form (a FormProvider) holds a ScheduleValue under
 * "schedule", or null for a one-off. The wording comes from the API.
 */
const ScheduleField = () => {
  const fieldStyles = useFieldStyles()
  const styles = useStyles()
  const { colors } = useTheme()
  const { control } = useFormContext()
  const { field, fieldState } = useController({ control, name: "schedule", rules: { validate: scheduleProblem } })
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
    <View>
      <Text style={fieldStyles.label}>Repeats</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Repeats: ${label}`}
        onPress={() => setOpen(!open)}
        style={[fieldStyles.field, !!fieldState.error && fieldStyles.invalid]}
      >
        <Text style={fieldStyles.value} numberOfLines={1}>{label}</Text>
        <View style={open && styles.flipped}><Icon name="ChevronDown" size={16} color={colors.muted} /></View>
      </Pressable>

      {open && (
        <View style={styles.panel}>
          <View accessibilityRole="radiogroup" style={styles.presets}>
            {presets.map((preset) => {
              const presetValue = toScheduleValue(preset.schedule)
              const on = !showCustom && sameSchedule(presetValue, value)
              return <PresetOption key={preset.label} on={on} onPress={() => choose(presetValue)}>{preset.label}</PresetOption>
            })}
            <PresetOption on={showCustom} onPress={() => { setCustom(true); if (!value) field.onChange(DEFAULT_SCHEDULE) }}>
              Custom…
            </PresetOption>
          </View>

          {showCustom && value && (
            <CustomSchedule value={value} onChange={field.onChange} date={date} onDone={() => valid && setOpen(false)} />
          )}
        </View>
      )}
      <FieldError message={fieldState.error?.message} />
    </View>
  )
}

const PresetOption = ({ on, onPress, children }: { on: boolean, onPress: () => void, children: string }) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => [styles.preset, on && styles.presetOn, pressed && !on && styles.pressed]}
    >
      <View style={[styles.radio, on && styles.radioOn]} />
      <Text style={[styles.presetText, on && styles.strong]}>{children}</Text>
    </Pressable>
  )
}

type EditorProps = { value: ScheduleValue, onChange: (value: ScheduleValue) => void, date: Date }

/** Any schedule: every [n] [unit], after it's done or on set days */
const CustomSchedule = ({ value, onChange, date, onDone }: EditorProps & { onDone: () => void }) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { colors } = useTheme()
  const setDays = !!value.setDays || hasSetDays(value)
  const canHaveSetDays = value.unit !== "days"
  const unit = UNITS.find((u) => u.value === value.unit) ?? UNITS[1]

  const setUnit = (next: ScheduleUnitEnum) =>
    onChange({ every: value.every, unit: next, ...(setDays && next !== "days" ? { setDays: true, ...setDaysFor(next, date) } : {}) })

  const setMode = (onSet: boolean) =>
    onChange(onSet ? { every: value.every, unit: value.unit, setDays: true, ...setDaysFor(value.unit, date) } : { every: value.every, unit: value.unit })

  return (
    <View style={styles.custom}>
      <View style={styles.everyRow}>
        <Text style={styles.body}>Every</Text>
        <View style={[fieldStyles.field, styles.everyInput]}>
          <TextInput
            keyboardType="number-pad"
            accessibilityLabel="How many"
            value={Number.isNaN(value.every) ? "" : String(value.every)}
            onChangeText={(next) => onChange({ ...value, every: next === "" ? NaN : Number(next) })}
            style={fieldStyles.input}
            selectionColor={colors.accent}
          />
        </View>
        <View style={styles.flex}>
          <Select
            value={value.unit}
            accessibilityLabel="Days, weeks, months or years"
            options={UNITS.map((u) => ({ value: u.value, label: value.every === 1 ? u.one : u.many }))}
            onChange={setUnit}
          />
        </View>
      </View>

      {canHaveSetDays && (
        <View accessibilityRole="radiogroup" style={styles.segmented}>
          {[{ on: false, text: "After it's done" }, { on: true, text: "On set days" }].map((option) => (
            <Pressable
              key={option.text}
              accessibilityRole="radio"
              accessibilityState={{ checked: setDays === option.on }}
              onPress={() => setMode(option.on)}
              style={[styles.segment, setDays === option.on && styles.segmentOn]}
            >
              <Text style={[styles.segmentText, setDays === option.on && styles.segmentTextOn]}>{option.text}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {!setDays && (
        <Text style={styles.hint}>
          Due {value.every === 1 ? `a ${unit.one}` : `${value.every} ${unit.many}`} after each time it&apos;s done, so doing it late moves it later.
        </Text>
      )}
      {setDays && value.unit === "weeks" && <WeekdayPicker value={value} onChange={onChange} />}
      {setDays && value.unit === "months" && <MonthPicker value={value} onChange={onChange} date={date} />}
      {setDays && value.unit === "years" && <DatesPicker value={value} onChange={onChange} date={date} />}

      <Pressable onPress={onDone} style={styles.done} hitSlop={8} accessibilityRole="button">
        <Text style={styles.link}>Done</Text>
      </Pressable>
    </View>
  )
}

const toggle = <T,>(list: T[] | null | undefined, item: T) =>
  (list ?? []).includes(item) ? (list ?? []).filter((other) => other !== item) : [...(list ?? []), item]

const Chip = ({ on, onPress, label, children, wide }: { on: boolean, onPress: () => void, label?: string, children: string | number, wide?: boolean }) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, wide ? styles.chipWide : styles.chipSeventh, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{children}</Text>
    </Pressable>
  )
}

const WeekdayPicker = ({ value, onChange }: Omit<EditorProps, "date">) => {
  const styles = useStyles()
  return (
    <View style={styles.grid}>
      {WEEK_ORDER.map((day) => (
        <Chip key={day} on={!!value.weekdays?.includes(day)} label={weekdayName(day, "long")}
          onPress={() => onChange({ ...value, weekdays: toggle(value.weekdays, day) })}>
          {weekdayName(day)}
        </Chip>
      ))}
    </View>
  )
}

/** Days of the month (and "Last day"), or weekdays in the month ("On the second Monday") */
const MonthPicker = ({ value, onChange, date }: EditorProps) => {
  const styles = useStyles()
  const byWeekday = !!value.weekdaysOfMonth?.length
  const base = { every: value.every, unit: value.unit, setDays: true }
  const late = value.days?.some((day) => day >= 29)

  return (
    <View style={styles.stack}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {[{ weekdays: false, text: "On days" }, { weekdays: true, text: "On the…" }].map((tab) => {
          const on = byWeekday === tab.weekdays
          return (
            <Pressable
              key={tab.text}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => !on && onChange({ ...base, ...setDaysFor("months", date, tab.weekdays ? "weekdays" : "days") })}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Text style={[styles.tabText, on && styles.tabTextOn]}>{tab.text}</Text>
            </Pressable>
          )
        })}
      </View>

      {!byWeekday ? (
        <View style={styles.stack}>
          <View style={styles.grid}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <Chip key={day} on={!!value.days?.includes(day)} label={`The ${ordinal(day)}`}
                onPress={() => onChange({ ...base, days: toggle(value.days, day) })}>
                {day}
              </Chip>
            ))}
          </View>
          <Chip wide on={!!value.days?.includes(-1)} onPress={() => onChange({ ...base, days: toggle(value.days, -1) })}>Last day</Chip>
          {late && <Text style={styles.hint}>In shorter months, it&apos;s due on the last day.</Text>}
        </View>
      ) : (
        <View style={styles.stack}>
          {value.weekdaysOfMonth!.map((pair, index) => {
            const update = (changes: Partial<typeof pair>) =>
              onChange({ ...base, weekdaysOfMonth: value.weekdaysOfMonth!.map((other, i) => (i === index ? { ...other, ...changes } : other)) })
            return (
              <View key={index} style={styles.pairRow}>
                <View style={styles.flex}>
                  <Select value={pair.week} accessibilityLabel="Which week" options={WEEKS_OF_MONTH} onChange={(week) => update({ week })} />
                </View>
                <View style={styles.flex}>
                  <Select value={pair.weekday} accessibilityLabel="Weekday"
                    options={WEEK_ORDER.map((day) => ({ value: day, label: weekdayName(day, "long") }))}
                    onChange={(weekday) => update({ weekday })} />
                </View>
                <IconButton icon="Cross2" size={16} label="Remove" disabled={value.weekdaysOfMonth!.length < 2}
                  onPress={() => onChange({ ...base, weekdaysOfMonth: value.weekdaysOfMonth!.filter((_, i) => i !== index) })} />
              </View>
            )
          })}
          <AddButton onPress={() => onChange({ ...base, weekdaysOfMonth: [...value.weekdaysOfMonth!, { week: 1, weekday: date.getDay() }] })}>
            Add another
          </AddButton>
        </View>
      )}
    </View>
  )
}

/** Up to 12 dates a year, each a month and a day */
const DatesPicker = ({ value, onChange, date }: EditorProps) => {
  const styles = useStyles()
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
    <View style={styles.stack}>
      {dates.map((entry, index) => {
        const [month, day] = entry.split("-").map(Number)
        return (
          <View key={index} style={styles.pairRow}>
            <View style={styles.flex}>
              <Select value={month} accessibilityLabel="Month" options={MONTHS.map((m) => ({ value: m, label: monthName(m) }))}
                onChange={(m) => setDate(index, m, day)} />
            </View>
            <View style={styles.dayCell}>
              <Select value={day} accessibilityLabel="Day"
                options={Array.from({ length: daysInMonth(month) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
                onChange={(d) => setDate(index, month, d)} />
            </View>
            <IconButton icon="Cross2" size={16} label="Remove" disabled={dates.length < 2}
              onPress={() => onChange({ ...base, dates: dates.filter((_, i) => i !== index) })} />
          </View>
        )
      })}
      {dates.length < MAX_DATES && <AddButton onPress={() => onChange({ ...base, dates: [...dates, nextDate()] })}>Add a date</AddButton>}
      {dates.some((entry) => entry === "02-29") && <Text style={styles.hint}>In other years, February 29 is due on the 28th.</Text>}
    </View>
  )
}

const AddButton = ({ onPress, children }: { onPress: () => void, children: ReactNode }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Pressable onPress={onPress} style={styles.add} hitSlop={6} accessibilityRole="button">
      <Icon name="Plus" size={16} color={colors.accent} />
      <Text style={styles.link}>{children}</Text>
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors, shadow }) => ({
  flipped: { transform: [{ rotate: "180deg" }] },
  panel: {
    marginTop: 8, gap: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: withAlpha(colors.raised, 0.3), padding: 12,
  },
  presets: { gap: 4 },
  preset: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderRadius: 8, paddingHorizontal: 10 },
  presetOn: { backgroundColor: withAlpha(colors.accentSoft, 0.6) },
  pressed: { backgroundColor: colors.raised },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
  radioOn: { borderWidth: 5, borderColor: colors.accent },
  presetText: { ...text.sm, color: colors.ink, flexShrink: 1 },
  strong: { fontWeight: "500" },
  custom: { gap: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  everyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  everyInput: { width: 72 },
  flex: { flex: 1, minWidth: 0 },
  body: { ...text.sm, color: colors.ink },
  segmented: { flexDirection: "row", gap: 4, borderRadius: 12, backgroundColor: withAlpha(colors.raised, 0.6), padding: 4 },
  segment: { flex: 1, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.surface, ...shadow.card },
  segmentText: { ...text.sm, color: colors.muted },
  segmentTextOn: { color: colors.ink, fontWeight: "500" },
  hint: { ...text.xs, color: colors.muted },
  done: { alignSelf: "flex-end" },
  link: { ...text.sm, fontWeight: "500", color: colors.accent },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: withAlpha(colors.raised, 0.6),
    alignItems: "center", justifyContent: "center",
  },
  // Seven to a row, as on the web's grid-cols-7
  chipSeventh: { width: "12.6%", flexGrow: 1 },
  chipWide: { alignSelf: "stretch" },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  chipText: { ...text.xs, fontWeight: "500", color: colors.muted },
  chipTextOn: { color: colors.accentInk },
  stack: { gap: 8 },
  tabs: { flexDirection: "row", gap: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { paddingBottom: 8, marginBottom: -1, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabOn: { borderBottomColor: colors.accent },
  tabText: { ...text.sm, color: colors.muted },
  tabTextOn: { color: colors.ink, fontWeight: "500" },
  pairRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dayCell: { width: 88 },
  add: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
}))

export default ScheduleField
