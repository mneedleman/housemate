import { type ReactNode, useRef } from "react"
import { Pressable, Text, View } from "react-native"
import { makeStyles, text, useTheme } from "@/lib/theme"
import Icon, { type IconName } from "../ui/Icon"
import Sheet from "./Sheet"

export type Option = {
  label: string
  onSelect: () => void
  icon?: IconName
  tone?: "default" | "danger"
}

type Props = {
  open: boolean
  onClose: () => void
  options: Option[]
  /** Optional content above the options, e.g. the signed-in user */
  header?: ReactNode
}

/** The phone version of the web's DropMenu: the same options, in a bottom sheet */
const MenuSheet = ({ open, onClose, options, header }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  // Runs once the sheet is gone, so whatever it opens (another sheet, a new screen) isn't behind it
  const chosen = useRef<Option | null>(null)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onClosed={() => {
        chosen.current?.onSelect()
        chosen.current = null
      }}
    >
      {header && <View style={styles.header}>{header}</View>}
      {options.map((option, i) => {
        const color = option.tone === "danger" ? colors.danger : colors.ink
        return (
          <Pressable
            key={`${option.label}-${i}`}
            accessibilityRole="menuitem"
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            onPress={() => {
              chosen.current = option
              onClose()
            }}
          >
            {option.icon && <Icon name={option.icon} size={16} color={option.tone === "danger" ? colors.danger : colors.muted} />}
            <Text style={[styles.label, { color }]}>{option.label}</Text>
          </Pressable>
        )
      })}
    </Sheet>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  header: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 4 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 14 },
  pressed: { backgroundColor: colors.raised },
  label: { ...text["15"] },
}))

export default MenuSheet
