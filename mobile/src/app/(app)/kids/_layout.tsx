import { Stack } from "expo-router"
import { useTheme } from "@/lib/theme"

// The kids list and each kid's page, under the app's header (each page has its own "All kids" link back)
export default function KidsLayout() {
  const { colors } = useTheme()
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
}
