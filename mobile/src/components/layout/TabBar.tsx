import { useRouter } from "expo-router"
import type { BottomTabBarProps } from "expo-router/js-tabs"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { makeStyles, useTheme, withAlpha } from "@/lib/theme"
import MenuSheet from "../sheet/MenuSheet"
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
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [menuOpen, setMenuOpen] = useState(false)
  const current = state.routes[state.index]?.name
  const go = (name: string) => router.navigate(`/${name}` as never)

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]} accessibilityRole="tabbar">
      <View style={styles.row}>
        <Tab label="Menu" icon="HamburgerMenu" active={MENU_ITEMS.some((item) => item.name === current)} onPress={() => setMenuOpen(true)} />
        {TAB_ITEMS.map((item) => (
          <Tab key={item.name} label={item.label} icon={item.icon} active={item.name === current} onPress={() => go(item.name)} />
        ))}
      </View>
      <MenuSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        options={MENU_ITEMS.map((item) => ({ label: item.label, icon: item.icon, onSelect: () => go(item.name) }))}
      />
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  bar: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: withAlpha(colors.surface, 0.95) },
  row: { flexDirection: "row", width: "100%", maxWidth: 512, alignSelf: "center" },
  tab: { flex: 1, height: 64, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: "500" },
}))

export default TabBar
