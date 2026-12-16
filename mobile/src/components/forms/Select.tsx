import { useState } from "react"
import { Pressable, ScrollView, Text } from "react-native"
import { makeStyles, text, useTheme } from "@/lib/theme"
import Sheet from "../sheet/Sheet"
import Icon from "../ui/Icon"
import { useFieldStyles } from "./fieldStyles"

export type SelectOption<V> = { value: V, label: string }

type Props<V> = {
  value: V | null | undefined
  options: SelectOption<V>[]
  onChange: (value: V) => void
  placeholder?: string
  /** For screen readers, when there's no visible label */
  accessibilityLabel?: string
  invalid?: boolean
  /** Shown above the choices */
  title?: string
  compact?: boolean
}

/**
 * The phone version of a <select>: a field showing the choice, which opens the options in a
 * sheet, with a tick by the current one.
 */
const Select = <V extends string | number>({
  value, options, onChange, placeholder = "Select…", accessibilityLabel, invalid, title, compact,
}: Props<V>) => {
  const fieldStyles = useFieldStyles()
  const styles = useStyles()
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.value === value)

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: selected?.label ?? placeholder }}
        onPress={() => setOpen(true)}
        style={[fieldStyles.field, invalid && fieldStyles.invalid, compact && styles.compact]}
      >
        <Text style={[fieldStyles.value, compact && styles.compactText, !selected && fieldStyles.placeholder]} numberOfLines={1}>
          {selected?.label ?? placeholder}
        </Text>
        <Icon name="ChevronDown" size={16} color={colors.muted} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        {title && <Text style={styles.title}>{title}</Text>}
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {options.map((option) => {
            const on = option.value === value
            return (
              <Pressable
                key={String(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
                style={({ pressed }) => [styles.option, pressed && styles.pressed, on && styles.selected]}
              >
                <Text style={[styles.optionText, on && styles.selectedText]}>{option.label}</Text>
                {on && <Icon name="Check" size={16} color={colors.accent} />}
              </Pressable>
            )
          })}
        </ScrollView>
      </Sheet>
    </>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  compact: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12 },
  compactText: { ...text.sm },
  title: { ...text.sm, fontWeight: "500", color: colors.muted, paddingHorizontal: 12, paddingBottom: 6 },
  list: { flexGrow: 0 },
  listContent: { paddingBottom: 4 },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 13 },
  pressed: { backgroundColor: colors.raised },
  selected: { backgroundColor: colors.accentSoft },
  optionText: { ...text["15"], color: colors.ink, flexShrink: 1 },
  selectedText: { fontWeight: "500" },
}))

export default Select
