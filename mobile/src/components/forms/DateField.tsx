import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker"
import { useState } from "react"
import { Platform, Pressable, Text, View } from "react-native"
import { makeStyles, useTheme } from "@/lib/theme"
import { toDateInput } from "@/utils/dateUtils"
import Sheet from "../sheet/Sheet"
import Button, { IconButton } from "../ui/Button"
import Icon from "../ui/Icon"
import { useFieldStyles } from "./fieldStyles"

type Mode = "date" | "time"

/** "2026-12-20" → that day at local midnight; "18:30" → today at that time */
const parse = (value: string, mode: Mode) => {
  if (mode === "date") return new Date(`${value}T00:00:00`)
  const [hours, minutes] = value.split(":").map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date
}

const pad = (n: number) => String(n).padStart(2, "0")
/** What the field holds: "YYYY-MM-DD", or "HH:MM" for a time */
const format = (date: Date, mode: Mode) =>
  mode === "date" ? toDateInput(date)! : `${pad(date.getHours())}:${pad(date.getMinutes())}`

const display = (date: Date, mode: Mode) =>
  mode === "date"
    ? date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    : date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })

type Props = {
  /** "YYYY-MM-DD" ("HH:MM" for a time), or empty */
  value: string | null | undefined
  onChange: (value: string) => void
  /** A time of day instead, like <input type="time"> */
  mode?: Mode
  /** "YYYY-MM-DD": the earliest day that can be picked */
  min?: string
  /** "YYYY-MM-DD": the latest day that can be picked */
  max?: string
  /** Offers an × to empty it */
  clearable?: boolean
  placeholder?: string
  accessibilityLabel?: string
  invalid?: boolean
}

/**
 * A date (or a time), chosen with the phone's own picker: in a sheet on iOS, the system dialog on
 * Android. Holds "YYYY-MM-DD" ("HH:MM"), like the web's <input type="date"> (type="time").
 */
const DateField = ({ value, onChange, mode = "date", min, max, clearable, placeholder, accessibilityLabel, invalid }: Props) => {
  const fieldStyles = useFieldStyles()
  const styles = useStyles()
  const { colors, scheme } = useTheme()
  const [open, setOpen] = useState(false)
  const date = value ? parse(value, mode) : undefined
  const [draft, setDraft] = useState<Date>(date ?? new Date())
  const minimumDate = min ? parse(min, "date") : undefined
  const maximumDate = max ? parse(max, "date") : undefined
  const empty = placeholder ?? (mode === "date" ? "Choose a date" : "Choose a time")

  const pick = () => {
    const now = new Date()
    const start = date ?? (minimumDate && minimumDate > now ? minimumDate : maximumDate && maximumDate < now ? maximumDate : now)
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: start,
        mode,
        minimumDate,
        maximumDate,
        onValueChange: (_event, picked) => onChange(format(picked, mode)),
      })
    } else {
      setDraft(start)
      setOpen(true)
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: date ? display(date, mode) : empty }}
        onPress={pick}
        style={[fieldStyles.field, invalid && fieldStyles.invalid]}
      >
        <Icon name={mode === "date" ? "Calendar" : "Clock"} size={16} color={colors.muted} />
        <Text style={[fieldStyles.value, !date && fieldStyles.placeholder]} numberOfLines={1}>
          {date ? display(date, mode) : empty}
        </Text>
        {clearable && date && <IconButton icon="Cross2" size={14} label={`Clear ${accessibilityLabel ?? mode}`} onPress={() => onChange("")} style={styles.clear} />}
      </Pressable>
      {Platform.OS === "ios" && (
        <Sheet open={open} onClose={() => setOpen(false)}>
          <View style={styles.picker}>
            <DateTimePicker
              value={draft}
              mode={mode}
              display={mode === "date" ? "inline" : "spinner"}
              minimumDate={minimumDate}
              maximumDate={maximumDate}
              accentColor={colors.accent}
              themeVariant={scheme}
              onValueChange={(_event, picked) => setDraft(picked)}
            />
          </View>
          <View style={styles.actions}>
            <Button variant="secondary" style={styles.action} onPress={() => setOpen(false)}>Cancel</Button>
            <Button style={styles.action} onPress={() => { onChange(format(draft, mode)); setOpen(false) }}>Done</Button>
          </View>
        </Sheet>
      )}
    </>
  )
}

const useStyles = makeStyles(() => ({
  clear: { width: 32, height: 32, marginRight: -8 },
  picker: { paddingHorizontal: 4 },
  actions: { flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingTop: 8 },
  action: { flex: 1 },
}))

export default DateField
