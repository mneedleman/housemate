import { ApolloProvider } from "@apollo/client/react"
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { ActivityIndicator, View } from "react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"
import AuthProvider from "@/auth/AuthProvider"
import { useAuth } from "@/auth/authContext"
import Toaster from "@/components/toast/Toaster"
import { apollo } from "@/lib/apollo"
import { useTheme } from "@/lib/theme"

const Routes = () => {
  const { ready, signedIn } = useAuth()
  const { colors } = useTheme()

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.canvas }}>
        <ActivityIndicator color={colors.muted} />
      </View>
    )
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
        {/* A kid's own screen, on a parent's phone: full screen, without the app's tabs and menus,
            and no swiping back, so it's left by its Done button */}
        <Stack.Screen name="kid/[id]" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* Where emailed links land, signed in or out (see +native-intent for how links arrive) */}
      <Stack.Screen name="verify-email/[token]" />
      <Stack.Screen name="reset-password/[token]" />
      <Stack.Screen name="invite/[token]" />
    </Stack>
  )
}

/** Navigation's own colors (backgrounds between screens, etc.) from the app's tokens */
const useNavigationTheme = () => {
  const { scheme, colors } = useTheme()
  const base = scheme === "dark" ? DarkTheme : DefaultTheme
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.canvas,
      card: colors.surface,
      text: colors.ink,
      border: colors.line,
    },
  }
}

export default function RootLayout() {
  const { scheme } = useTheme()
  return (
    <SafeAreaProvider>
      <ThemeProvider value={useNavigationTheme()}>
        <ApolloProvider client={apollo}>
          <AuthProvider>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <Routes />
            <Toaster />
          </AuthProvider>
        </ApolloProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
