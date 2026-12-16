import { Stack } from "expo-router"
import { useTheme } from "@/lib/theme"

// Screens for signed-out users
export default function AuthStack() {
  const { colors } = useTheme()
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
}
