import { Stack } from "expo-router"
import { colors } from "@/lib/theme"

// Screens for signed-in users
export default function AppLayout() {
  return <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }} />
}
