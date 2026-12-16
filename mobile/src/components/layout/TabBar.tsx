import { useRouter } from "expo-router"
import type { BottomTabBarProps } from "expo-router/js-tabs"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { makeStyles, useTheme, withAlpha } from "@/lib/theme"
import MenuSheet from "../sheet/MenuSheet"
import { useCreate } from "./createContext"
import Icon, { type IconName } from "../ui/Icon"
import { MENU_ITEMS, TAB_ITEMS } from "./nav"

type TabProps = { label: string, icon: IconName, active: boolean, onPress: () => void }

const Tab = ({ label, icon, active, onPress }: TabProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const color = active ? colors.accent : colors.muted
  return (
    <Pressable style={styles.tab} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={label}>
      <Icon name={icon} size={20} color={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  )
}

/** The web's bottom tab bar on phones: Menu (the pages without a tab), then a tab per main page */
const TabBar = ({ state }: BottomTabBarProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [menuOpen, setMenuOpen] = useState(false)
  const current = state.routes[state.index]?.name
  const go = (path: string) => router.navigate(path as never)
  const { openCreate, createLabel } = useCreate()

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]} accessibilityRole="tabbar">
      {/* The web's floating + on phones, for pages that can create something */}
      {createLabel && (
        <Pressable accessibilityRole="button" accessibilityLabel={createLabel} onPress={openCreate}
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}>
          <Icon name="Plus" size={24} color={colors.accentInk} />
        </Pressable>
      )}
      <View style={styles.row}>
        <Tab label="Menu" icon="HamburgerMenu" active={MENU_ITEMS.some((item) => item.name === current)} onPress={() => setMenuOpen(true)} />
        {TAB_ITEMS.map((item) => (
          <Tab key={item.name} label={item.label} icon={item.icon} active={item.name === current} onPress={() => go(item.path)} />
        ))}
      </View>
      <MenuSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        options={MENU_ITEMS.map((item) => ({ label: item.label, icon: item.icon, onSelect: () => go(item.path) }))}
      />
    </View>
  )
}

const useStyles = makeStyles(({ colors, shadow }) => ({
  fab: {
    position: "absolute", right: 16, top: -72, width: 56, height: 56, borderRadius: 16,
    alignItems: "center", justifyContent: "center", backgroundColor: colors.accent, ...shadow.pop,
  },
  fabPressed: { transform: [{ scale: 0.95 }] },
  bar: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: withAlpha(colors.surface, 0.95) },
  row: { flexDirection: "row", width: "100%", maxWidth: 512, alignSelf: "center" },
  tab: { flex: 1, height: 64, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: "500" },
}))

export default TabBar
