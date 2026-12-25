import { Tabs } from "expo-router/js-tabs"
import { useAuth } from "@/auth/authContext"
import TermsPrompt from "@/components/auth/TermsPrompt"
import AppHeader from "@/components/layout/AppHeader"
import CreateProvider from "@/components/layout/CreateProvider"
import { NAV_ITEMS, TAB_ITEMS, navItemFor } from "@/components/layout/nav"
import TabBar from "@/components/layout/TabBar"
import { useShoppingSync } from "@/components/shopping/useShoppingList"
import useLiveUpdates from "@/hooks/useLiveUpdates"
import usePushNotifications from "@/hooks/usePushNotifications"
import useTimeZoneSync from "@/hooks/useTimeZoneSync"
import { useTheme } from "@/lib/theme"

// Signed-in screens: the web's phone layout, with its header and bottom tab bar. Pages without a
// tab of their own are routes here too, reached from the bar's Menu. The dashboard is the index
// route, so signing in (which lands on "/") shows it straight away, with no redirect in between.
export default function AppLayout() {
  const { colors } = useTheme()
  // Keeps reminders on the phone's time zone, as the web does with the browser's
  useTimeZoneSync()
  // Housemates' changes show up without refreshing, as on the web
  useLiveUpdates()
  usePushNotifications()
  // The shopping list is kept ready for the shop, where there may be no signal
  useShoppingSync()
  const { currentUser } = useAuth()

  // In place of the app until they've agreed to the current terms, as on the web
  if (currentUser && currentUser.termsAccepted === false) return <TermsPrompt />

  return (
    <CreateProvider>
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
    </CreateProvider>
  )
}
