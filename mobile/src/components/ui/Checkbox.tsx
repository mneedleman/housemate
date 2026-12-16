import type { ReactNode } from "react"
import { Pressable, Text, View } from "react-native"
import { makeStyles, text, useTheme } from "@/lib/theme"
import Icon from "./Icon"

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  /** A second, muted line under the label */
  detail?: string
  disabled?: boolean
}

/** A checkbox and its label, the whole row tappable (the web's accent-colored checkboxes) */
const Checkbox = ({ checked, onChange, label, detail, disabled }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.row, disabled && styles.disabled]}
      hitSlop={4}
    >
      <View style={[styles.box, checked && styles.checked]}>
        {checked && <Icon name="Check" size={14} color={colors.accentInk} />}
      </View>
      <View style={styles.text}>
        {typeof label === "string" ? <Text style={styles.label}>{label}</Text> : label}
        {detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 },
  disabled: { opacity: 0.5 },
  box: {
    width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: colors.muted, marginTop: 1,
    alignItems: "center", justifyContent: "center",
  },
  checked: { backgroundColor: colors.accent, borderColor: colors.accent },
  text: { flex: 1, minWidth: 0 },
  label: { ...text.sm, color: colors.ink },
  detail: { ...text.sm, color: colors.muted },
}))

export default Checkbox
