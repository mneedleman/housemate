import { useState } from "react"
import { useForm } from "react-hook-form"
import { Linking, Text, View } from "react-native"
import type { SignupMutationVariables } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text, useTheme } from "@/lib/theme"
import FormInput from "../forms/FormInput"
import Button from "../ui/Button"
import Icon from "../ui/Icon"
import TextLink from "./TextLink"

const SignupForm = ({ toggleSignup }: { toggleSignup: () => void }) => {
  const styles = useStyles()
  const { signup } = useAuth()
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<SignupMutationVariables>()
  const [sentTo, setSentTo] = useState<string | null>(null)

  const submit = handleSubmit((data) => {
    const email = data.email.trim()
    return signup({ ...data, email }).then((sent) => { if (sent) setSentTo(email) })
  })

  if (sentTo) return <CheckYourEmail email={sentTo} onBack={toggleSignup} />

  return (
    <View>
      <View style={styles.form}>
        <FormInput
          control={control}
          name="name"
          label="Name"
          icon="Person"
          placeholder="Alex Rivera"
          autoComplete="name"
          textContentType="name"
          errorMessage="Tell us what to call you"
          required
        />
        <FormInput
          control={control}
          name="email"
          label="Email"
          icon="EnvelopeClosed"
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          errorMessage="Email is required"
          required
        />
        <FormInput
          control={control}
          name="password"
          label="Password"
          icon="LockClosed"
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => submit()}
          errorMessage="Password is required"
          validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"}
          required
        />
        <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Create account</Button>
        <TermsAgreement />
      </View>
      <View style={styles.footer}>
        <Text style={styles.muted}>Already have an account? </Text>
        <TextLink onPress={toggleSignup}>Log in</TextLink>
      </View>
    </View>
  )
}

/** Creating an account records agreeing to the current terms, as on the web */
const TermsAgreement = () => {
  const styles = useStyles()
  return (
    <Text style={styles.terms}>
      By creating an account, you agree to the{" "}
      <Text style={styles.termsLink} onPress={() => Linking.openURL(`${WEB_URL}/terms`)}>Terms of Service</Text>
      {" "}and{" "}
      <Text style={styles.termsLink} onPress={() => Linking.openURL(`${WEB_URL}/privacy`)}>Privacy Policy</Text>.
    </Text>
  )
}

/** Shown after signup. Worded to fit both a new account and an email that already had one. */
const CheckYourEmail = ({ email, onBack }: { email: string, onBack: () => void }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.form}>
      <Icon name="EnvelopeClosed" size={32} color={colors.accent} />
      <Text style={styles.body}>
        Check your inbox at <Text style={styles.strong}>{email}</Text>. We&apos;ve sent a link to confirm your
        email and finish signing up.
      </Text>
      <Text style={styles.muted}>The link expires in 2 days. Not there? Check your spam folder.</Text>
      <Button variant="secondary" block onPress={onBack} style={styles.submit}>Back to log in</Button>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  submit: { marginTop: 8 },
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 24 },
  muted: { ...text.sm, color: colors.muted },
  body: { ...text["15"], color: colors.ink },
  strong: { fontWeight: "500" },
  terms: { ...text.xs, color: colors.muted, textAlign: "center" },
  termsLink: { textDecorationLine: "underline" },
}))

export default SignupForm
