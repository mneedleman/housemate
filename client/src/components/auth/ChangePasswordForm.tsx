import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { LockClosedIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { ChangePasswordDocument, type ChangePasswordMutationVariables } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { useAuth } from "./authContext"

type FormValues = ChangePasswordMutationVariables & { confirmPassword: string }

/** Changing the password signs out every other session; this one carries on with a new token. */
const ChangePasswordForm = () => {
  const [changePassword] = useMutation(ChangePasswordDocument)
  const { startSession } = useAuth()
  const { close } = useModal()
  const formMethods = useForm<FormValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const onSubmit: SubmitHandler<FormValues> = ({ currentPassword, newPassword }) =>
    changePassword({ variables: { currentPassword, newPassword } })
      .then((res) => {
        const token = res.data?.changePassword?.token
        if (!token) throw new Error("No token")
        startSession(token)
        toast.success("Password changed. Other devices have been signed out.")
        close()
      })
      .catch((error) =>
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't change your password")
      )

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<FormValues>
          label="Current password"
          fieldName="currentPassword"
          type="password"
          autoComplete="current-password"
          icon={<LockClosedIcon />}
          errorMessage="Enter your current password"
          required
        />
        <FormInput<FormValues>
          label="New password"
          fieldName="newPassword"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          icon={<LockClosedIcon />}
          errorMessage="Enter a new password"
          validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"}
          required
        />
        <FormInput<FormValues>
          label="Confirm new password"
          fieldName="confirmPassword"
          type="password"
          autoComplete="new-password"
          icon={<LockClosedIcon />}
          errorMessage="Enter the new password again"
          validate={(value, { newPassword }) => value === newPassword || "Passwords don't match"}
          required
        />
        <FormActions submitLabel="Change password" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default ChangePasswordForm
