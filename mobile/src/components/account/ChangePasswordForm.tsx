import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { ChangePasswordDocument, type ChangePasswordMutationVariables } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

type FormValues = ChangePasswordMutationVariables & { confirmPassword: string }

/** Changing the password signs out every other session; this one carries on with a new token. */
const ChangePasswordForm = () => {
  const [changePassword] = useMutation(ChangePasswordDocument)
  const { startSession } = useAuth()
  const { close } = useModal()
  const formMethods = useForm<FormValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(({ currentPassword, newPassword }) =>
    changePassword({ variables: { currentPassword, newPassword } })
      .then(async (res) => {
        const token = res.data?.changePassword?.token
        if (!token) throw new Error("No token")
        await startSession(token)
        toast.success("Password changed. Other devices have been signed out.")
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't change your password")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<FormValues> name="currentPassword" label="Current password" icon="LockClosed" secureTextEntry
          autoComplete="current-password" textContentType="password" errorMessage="Enter your current password" required />
        <FormInput<FormValues> name="newPassword" label="New password" icon="LockClosed" secureTextEntry placeholder="At least 8 characters"
          autoComplete="new-password" textContentType="newPassword" errorMessage="Enter a new password" required
          validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"} />
        <FormInput<FormValues> name="confirmPassword" label="Confirm new password" icon="LockClosed" secureTextEntry
          autoComplete="new-password" textContentType="newPassword" errorMessage="Enter the new password again" required
          validate={(value, { newPassword }) => value === newPassword || "Passwords don't match"}
          returnKeyType="done" onSubmitEditing={() => submit()} />
        <FormActions submitLabel="Change password" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default ChangePasswordForm
