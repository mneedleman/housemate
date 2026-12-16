import { useLocalSearchParams } from "expo-router"
import { useState } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import AuthLayout from "@/components/auth/AuthLayout"
import LoginForm from "@/components/auth/LoginForm"
import SignupForm from "@/components/auth/SignupForm"
import TextLink from "@/components/auth/TextLink"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text, useTheme } from "@/lib/theme"

export default function LoginScreen() {
  const styles = useStyles()
  const { shadow } = useTheme()
  // /login?signup opens on the sign-up tab, as on the web
  const params = useLocalSearchParams<{ signup?: string }>()
  const [signup, setSignup] = useState(params.signup !== undefined)
  const toggleSignup = () => setSignup((value) => !value)

  return (
    <AuthLayout
      title={signup ? "Create your account" : "Welcome back"}
      subtitle={signup ? "It takes less than a minute." : "Log in to see what's going on at home."}
    >
      <View style={styles.tabs} accessibilityRole="tablist">
        {[
          { label: "Log in", active: !signup, onPress: () => setSignup(false) },
          { label: "Sign up", active: signup, onPress: () => setSignup(true) },
        ].map((tab) => (
          <Pressable
            key={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab.active }}
            onPress={tab.onPress}
            style={[styles.tab, tab.active && [styles.activeTab, shadow.card]]}
          >
            <Text style={[styles.tabLabel, tab.active && styles.activeLabel]}>{tab.label}</Text>
          </Pressable>
        ))}
      </View>

      {signup ? <SignupForm toggleSignup={toggleSignup} /> : <LoginForm toggleSignup={toggleSignup} />}

      <View style={styles.footer}>
        <Text style={styles.muted}>New to No Butler? </Text>
        <TextLink onPress={() => Linking.openURL(WEB_URL)}>See what it does</TextLink>
      </View>
    </AuthLayout>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  tabs: { flexDirection: "row", backgroundColor: colors.raised, borderRadius: 12, padding: 4, marginBottom: 24 },
  tab: { flex: 1, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  activeTab: { backgroundColor: colors.surface },
  tabLabel: { ...text.sm, fontWeight: "500", color: colors.muted },
  activeLabel: { color: colors.ink },
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 32 },
  muted: { ...text.sm, color: colors.muted },
}))
