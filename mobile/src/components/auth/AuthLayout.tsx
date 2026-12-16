import type { PropsWithChildren, ReactNode } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { makeStyles, text, tight } from "@/lib/theme"
import Logo from "../layout/Logo"

type Props = {
  title: ReactNode
  subtitle?: ReactNode
}

/** The web's auth column as it looks on a phone: logo, title and subtitle above the form */
const AuthLayout = ({ title, subtitle, children }: PropsWithChildren<Props>) => {
  const styles = useStyles()
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.column}>
            <View style={styles.heading}>
              <Logo />
              <Text style={styles.title}>{title}</Text>
              {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
            </View>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 40 },
  column: { width: "100%", maxWidth: 384, alignSelf: "center" },
  heading: { alignItems: "center", marginBottom: 32 },
  title: { ...text["2xl"], ...tight(24), fontWeight: "600", color: colors.ink, marginTop: 24, textAlign: "center" },
  subtitle: { ...text.sm, color: colors.muted, marginTop: 4, textAlign: "center" },
}))

export default AuthLayout
