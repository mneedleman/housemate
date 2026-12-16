import { Tabs } from "expo-router/js-tabs"
import AppHeader from "@/components/layout/AppHeader"
import { NAV_ITEMS, TAB_ITEMS, navItemFor } from "@/components/layout/nav"
import TabBar from "@/components/layout/TabBar"
import { useTheme } from "@/lib/theme"

// Signed-in screens: the web's phone layout, with its header and bottom tab bar. Pages without a
// tab of their own are routes here too, reached from the bar's Menu. The dashboard is the index
// route, so signing in (which lands on "/") shows it straight away, with no redirect in between.
export default function AppLayout() {
  const { colors } = useTheme()
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={({ route }) => ({
        header: () => <AppHeader title={navItemFor(route.name)?.label ?? "No Butler"} />,
        sceneStyle: { backgroundColor: colors.canvas },
      })}
    >
      {NAV_ITEMS.map((item) => (
        <Tabs.Screen
          key={item.name}
          name={item.name}
          options={{ title: item.label, href: TAB_ITEMS.includes(item) ? undefined : null }}
        />
      ))}
    </Tabs>
  )
}
