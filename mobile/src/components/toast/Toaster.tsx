import { useEffect, useState } from "react"
import { Animated, Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { makeStyles, text, useTheme } from "@/lib/theme"
import Icon, { type IconName } from "../ui/Icon"
import { dismiss, subscribe, type ToastItem, type ToastKind } from "./toast"

const ICONS: Record<ToastKind, IconName> = { success: "CheckCircled", error: "ExclamationTriangle", info: "Bell" }

const Toast = ({ item }: { item: ToastItem }) => {
  const styles = useStyles()
  const { colors, shadow } = useTheme()
  const [appear] = useState(() => new Animated.Value(0))
  const [acting, setActing] = useState(false)

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 160, useNativeDriver: true }).start()
    const timer = setTimeout(() => dismiss(item.id), item.duration)
    return () => clearTimeout(timer)
  }, [appear, item.id, item.duration])

  const color = { success: colors.ok, error: colors.danger, info: colors.accent }[item.kind]

  return (
    <Animated.View
      style={[
        styles.toast, shadow.pop,
        { opacity: appear, transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] },
      ]}
    >
      {item.render ? (
        <View style={styles.custom} accessibilityRole="alert" accessibilityLabel={item.message}>
          {item.render(() => dismiss(item.id))}
        </View>
      ) : (
        <Pressable style={styles.body} onPress={() => dismiss(item.id)} accessibilityRole="alert">
          <Icon name={ICONS[item.kind]} size={18} color={color} />
          <Text style={styles.message}>{item.message}</Text>
        </Pressable>
      )}
      {item.action && (
        <Pressable
          disabled={acting}
          onPress={() => {
            setActing(true)
            item.action!.onPress().finally(() => dismiss(item.id))
          }}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed, acting && styles.acting]}
        >
          <Text style={styles.actionLabel}>{item.action.label}</Text>
        </Pressable>
      )}
    </Animated.View>
  )
}

/** Shows toasts at the top of the screen, like the web's ToastContainer (top-center) */
const Toaster = () => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [items, setItems] = useState<ToastItem[]>([])
  useEffect(() => subscribe(setItems), [])

  if (!items.length) return null
  return (
    <View pointerEvents="box-none" style={[styles.stack, { top: insets.top + 8 }]}>
      {items.map((item) => <Toast key={item.id} item={item} />)}
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  stack: { position: "absolute", left: 16, right: 16, gap: 8, alignItems: "center" },
  toast: {
    width: "100%", maxWidth: 480, flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    paddingLeft: 14, paddingRight: 8, minHeight: 52,
  },
  body: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  message: { ...text.sm, color: colors.ink, flexShrink: 1 },
  custom: { flex: 1, paddingVertical: 14, paddingRight: 6 },
  action: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  actionPressed: { backgroundColor: colors.accentSoft },
  acting: { opacity: 0.5 },
  actionLabel: { ...text.sm, fontWeight: "600", color: colors.accent },
}))

export default Toaster
