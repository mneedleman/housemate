import { useMemo, useState } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { describeTimeZone, searchTimeZones } from "@/utils/timeZones"
import { useFieldStyles } from "../forms/fieldStyles"
import Button from "../ui/Button"
import Icon from "../ui/Icon"

type Props = {
  /** The account's time zone; null until a device has reported one (treated as UTC) */
  value?: string | null
  /** Chosen by hand, rather than following the device */
  manual: boolean
  deviceZone: string
  /** manual false: follow the device (deviceZone) from now on */
  onChoose: (zone: string, manual: boolean) => void
}

type OptionProps = { selected: boolean, onPress: () => void, children: string, detail?: string }

const Option = ({ selected, onPress, children, detail }: OptionProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
      <View style={styles.optionText}>
        <Text style={styles.optionLabel} numberOfLines={1}>{children}</Text>
        {detail && <Text style={styles.small}>{detail}</Text>}
      </View>
      {selected && <Icon name="Check" size={16} color={colors.accent} />}
    </Pressable>
  )
}

/** The time zone reminders follow: this phone's automatically, or one chosen from the list */
const TimeZonePicker = ({ value, manual, deviceZone, onChoose }: Props) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const current = describeTimeZone(value ?? "UTC")
  const device = describeTimeZone(deviceZone)
  const matches = useMemo(() => (open ? searchTimeZones(query).slice(0, 60) : []), [open, query])

  const choose = (zone: string, isManual: boolean) => {
    onChoose(zone, isManual)
    setOpen(false)
    setQuery("")
  }

  return (
    <View>
      <Text style={fieldStyles.label}>Time zone</Text>
      <View style={styles.row}>
        <View style={styles.optionText}>
          <Text style={styles.body} numberOfLines={1}>{current.label}</Text>
          <Text style={styles.small}>{manual ? "Chosen by you" : "Automatic, from the device you last opened No Butler on"}</Text>
        </View>
        <Button variant="secondary" size="sm" onPress={() => setOpen(!open)}>{open ? "Cancel" : "Change"}</Button>
      </View>

      {open && (
        <View style={styles.panel}>
          <View style={[fieldStyles.field, styles.search]}>
            <Icon name="MagnifyingGlass" size={16} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search by city or time zone"
              accessibilityLabel="Search time zones"
              placeholderTextColor={withAlpha(colors.muted, 0.8)}
              selectionColor={colors.accent}
              autoCorrect={false}
              style={fieldStyles.input}
            />
          </View>
          {!query && <Option selected={!manual} onPress={() => choose(deviceZone, false)} detail={`This phone: ${device.label}`}>Automatic</Option>}
          {matches.map((zone) => (
            <Option key={zone.id} selected={manual && zone.id === value} onPress={() => choose(zone.id, true)} detail={zone.offset || undefined}>
              {zone.label}
            </Option>
          ))}
          {query && matches.length === 0 && <Text style={styles.empty}>No matching time zones</Text>}
        </View>
      )}
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  body: { ...text.sm, color: colors.ink },
  small: { ...text.xs, color: colors.muted },
  panel: { marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 8, gap: 2 },
  search: { marginBottom: 6 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  pressed: { backgroundColor: colors.raised },
  optionText: { flex: 1, minWidth: 0 },
  optionLabel: { ...text.sm, color: colors.ink },
  empty: { ...text.sm, color: colors.muted, textAlign: "center", paddingVertical: 16 },
}))

export default TimeZonePicker
