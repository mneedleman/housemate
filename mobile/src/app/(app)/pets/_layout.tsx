import { Stack } from "expo-router"
import { useTheme } from "@/lib/theme"

// The pets list and each pet's page, under the app's header (each page has its own "All pets" link back)
export default function PetsLayout() {
  const { colors } = useTheme()
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
}
