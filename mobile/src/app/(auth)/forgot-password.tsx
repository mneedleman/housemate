import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { RequestPasswordResetDocument, type RequestPasswordResetMutationVariables } from "@/__generated__/types"
import AuthLayout from "@/components/auth/AuthLayout"
import BotCheck, { useBotCheck } from "@/components/auth/BotCheck"
import TextLink from "@/components/auth/TextLink"
import FormInput from "@/components/forms/FormInput"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import { makeStyles, text } from "@/lib/theme"

/** Asks for a reset link. The answer is the same whether or not the email has an account. */
export default function ForgotPasswordScreen() {
  const styles = useStyles()
  const router = useRouter()
  const [requestReset] = useMutation(RequestPasswordResetDocument)
  const formMethods = useForm<RequestPasswordResetMutationVariables>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const [sentTo, setSentTo] = useState<string | null>(null)
  const botCheck = useBotCheck("password_reset")

  const submit = handleSubmit(({ email }) => {
    if (botCheck.waiting) return void toast.info("One moment: checking that you're not a robot.")

    return requestReset({ variables: { email: email.trim(), botCheckToken: botCheck.token } })
      .then(() => setSentTo(email.trim()))
      .catch((error) => {
        botCheck.reset() // its token is used up
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't send a reset link")
      })
  })

  return (
    <AuthLayout
      title={sentTo ? "Check your email" : "Reset your password"}
      subtitle={sentTo ? undefined : "We'll email you a link to choose a new one."}
    >
      {sentTo ? (
        <View style={styles.form}>
          <Text style={styles.body}>
            If <Text style={styles.strong}>{sentTo}</Text> has a No Butler account, a reset link is on its way.
          </Text>
          <Text style={styles.muted}>The link expires in 30 minutes. Not there? Check your spam folder.</Text>
        </View>
      ) : (
        <FormProvider {...formMethods}>
        <View style={styles.form}>
          <FormInput
              name="email"
            label="Email"
            icon="EnvelopeClosed"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => submit()}
            errorMessage="Enter your email"
            required
          />
          <BotCheck {...botCheck.widget} />
          <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Send reset link</Button>
        </View>
        </FormProvider>
      )}
      <View style={styles.footer}>
        <TextLink onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))}>Back to log in</TextLink>
      </View>
    </AuthLayout>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  submit: { marginTop: 8 },
  footer: { alignItems: "center", marginTop: 24 },
  muted: { ...text.sm, color: colors.muted },
  body: { ...text["15"], color: colors.ink },
  strong: { fontWeight: "500" },
}))
