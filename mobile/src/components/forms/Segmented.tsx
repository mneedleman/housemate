import { Pressable, Text, View } from "react-native"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import Icon, { type IconName } from "../ui/Icon"
import { useFieldStyles } from "./fieldStyles"

export type SegmentedOption<V> = { value: V, label: string, icon?: IconName }

type Props<V> = {
  label?: string
  value: V
  options: SegmentedOption<V>[]
  onChange: (value: V) => void
}

/** The web's equal-width radio pills in a tray ("Who can see it", "Assigned to") */
const Segmented = <V extends string | boolean>({ label, value, options, onChange }: Props<V>) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { colors } = useTheme()
  return (
    <View>
      {label && <Text style={fieldStyles.label}>{label}</Text>}
      <View style={styles.tray} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((option) => {
          const selected = option.value === value
          const color = selected ? colors.ink : colors.muted
          return (
            <Pressable key={String(option.value)} accessibilityRole="radio" accessibilityState={{ selected }}
              onPress={() => onChange(option.value)} style={[styles.option, selected && styles.selected]}>
              {option.icon && <Icon name={option.icon} size={14} color={color} />}
              <Text style={[styles.label, { color }]} numberOfLines={2}>{option.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors, shadow }) => ({
  tray: {
    flexDirection: "row", gap: 4, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: withAlpha(colors.raised, 0.6),
  },
  option: {
    flex: 1, minHeight: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6,
  },
  selected: { backgroundColor: colors.surface, ...shadow.card },
  label: { ...text.sm, fontWeight: "500", textAlign: "center" },
}))

export default Segmented
