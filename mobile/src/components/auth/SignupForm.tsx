import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import type { SignupMutationVariables } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { toast } from "../toast/toast"
import FormInput from "../forms/FormInput"
import Button from "../ui/Button"
import Icon from "../ui/Icon"
import BotCheck, { useBotCheck } from "./BotCheck"
import TermsAgreement from "./TermsAgreement"
import TextLink from "./TextLink"

const SignupForm = ({ toggleSignup }: { toggleSignup: () => void }) => {
  const styles = useStyles()
  const { signup } = useAuth()
  const formMethods = useForm<SignupMutationVariables>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const [sentTo, setSentTo] = useState<string | null>(null)
  const botCheck = useBotCheck("signup")

  const submit = handleSubmit((data) => {
    if (botCheck.waiting) return void toast.info("One moment: checking that you're not a robot.")

    const email = data.email.trim()
    return signup({ ...data, email, botCheckToken: botCheck.token }).then((sent) => {
      if (sent) setSentTo(email)
      else botCheck.reset() // its token is used up
    })
  })

  if (sentTo) return <CheckYourEmail email={sentTo} onBack={toggleSignup} />

  return (
    <FormProvider {...formMethods}>
      <View>
        <View style={styles.form}>
          <FormInput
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
          <BotCheck {...botCheck.widget} />
          <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Create account</Button>
          <TermsAgreement />
        </View>
        <View style={styles.footer}>
          <Text style={styles.muted}>Already have an account? </Text>
          <TextLink onPress={toggleSignup}>Log in</TextLink>
        </View>
      </View>
    </FormProvider>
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
}))

export default SignupForm
