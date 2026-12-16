import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { useLocalSearchParams, useRouter } from "expo-router"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { ResetPasswordDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import AuthLayout from "@/components/auth/AuthLayout"
import TextLink from "@/components/auth/TextLink"
import FormInput from "@/components/forms/FormInput"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import { makeStyles, text } from "@/lib/theme"

type FormValues = { newPassword: string, confirmPassword: string }

/** Where the emailed reset link lands. Resetting signs out every other session and signs in here. */
export default function ResetPasswordScreen() {
  const styles = useStyles()
  const { token = "" } = useLocalSearchParams<{ token: string }>()
  const [resetPassword] = useMutation(ResetPasswordDocument)
  const { startSession } = useAuth()
  const router = useRouter()
  const formMethods = useForm<FormValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(({ newPassword }) =>
    resetPassword({ variables: { token, newPassword } })
      .then(async (res) => {
        const value = res.data?.resetPassword?.token
        if (!value) throw new Error("No token")
        await startSession(value)
        toast.success("Password changed. You're signed in.")
        router.replace("/")
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't reset your password")))

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out everywhere else.">
      <FormProvider {...formMethods}>
        <View style={styles.form}>
          <FormInput<FormValues> name="newPassword" label="New password" secureTextEntry autoComplete="new-password"
            textContentType="newPassword" placeholder="At least 8 characters" icon="LockClosed" errorMessage="Enter a new password"
            validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"} required />
          <FormInput<FormValues> name="confirmPassword" label="Confirm new password" secureTextEntry autoComplete="new-password"
            textContentType="newPassword" icon="LockClosed" errorMessage="Enter the new password again"
            validate={(value, { newPassword }) => value === newPassword || "Passwords don't match"} required />
          <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Set password and sign in</Button>
        </View>
      </FormProvider>
      <View style={styles.footer}>
        <Text style={styles.muted}>Link expired?</Text>
        <TextLink onPress={() => router.replace("/forgot-password")}>Get a new one</TextLink>
      </View>
    </AuthLayout>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  submit: { marginTop: 8 },
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, marginTop: 24 },
  muted: { ...text.sm, color: colors.muted },
}))
