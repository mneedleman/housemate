import { useState } from "react"
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useAuth } from "@/auth/authContext"
import { colors } from "@/lib/theme"

export default function LoginScreen() {
  const { login } = useAuth()
  // Prefilled seed credentials are a dev-only convenience, as on the web
  const [email, setEmail] = useState(__DEV__ ? "test@example.com" : "")
  const [password, setPassword] = useState(__DEV__ ? "password" : "")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    setSubmitting(true)
    setError(await login({ email: email.trim(), password }))
    setSubmitting(false)
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.form}>
        <Text style={styles.title}>We Have No Butler</Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={styles.button} onPress={submit} disabled={submitting}>
          {submitting ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>Log in</Text>}
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  form: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 28, fontWeight: "700", color: colors.text, marginBottom: 12, textAlign: "center" },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12,
    fontSize: 16, backgroundColor: "#fff", color: colors.text,
  },
  error: { color: colors.error },
  button: { backgroundColor: colors.primary, borderRadius: 8, padding: 14, alignItems: "center" },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: "600" },
})
