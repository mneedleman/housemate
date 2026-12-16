import { useRouter } from "expo-router"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import type { LoginMutationVariables } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FormInput from "../forms/FormInput"
import Button from "../ui/Button"
import TextLink from "./TextLink"

// Prefilled seed credentials are a dev-only convenience, as on the web
const defaultValues = __DEV__ ? { email: "test@example.com", password: "password" } : undefined

const LoginForm = ({ toggleSignup }: { toggleSignup: () => void }) => {
  const styles = useStyles()
  const router = useRouter()
  const { login } = useAuth()
  const formMethods = useForm<LoginMutationVariables>({ defaultValues })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const submit = handleSubmit((data) => login({ ...data, email: data.email.trim() }))

  return (
    <FormProvider {...formMethods}>
      <View>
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
            errorMessage="Enter your email"
            required
          />
          <FormInput
            name="password"
            label="Password"
            icon="LockClosed"
            placeholder="••••••••"
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => submit()}
            errorMessage="Enter your password"
            required
          />
          <View style={styles.forgot}>
            <TextLink onPress={() => router.push("/forgot-password")}>Forgot password?</TextLink>
          </View>
          <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Log in</Button>
        </View>
        <View style={styles.footer}>
          <Text style={styles.muted}>New here? </Text>
          <TextLink onPress={toggleSignup}>Create an account</TextLink>
        </View>
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  forgot: { alignSelf: "flex-end", marginTop: -8 },
  submit: { marginTop: 8 },
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 24 },
  muted: { ...text.sm, color: colors.muted },
}))

export default LoginForm
