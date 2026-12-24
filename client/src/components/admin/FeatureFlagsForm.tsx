import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { LockClosedIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { AdminFlagsUrlDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"

type FormValues = { password: string }

/**
 * System admins: the password opens the feature flags dashboard. The API serves it and signs this
 * browser in to it from a one-minute, one-use link (Admin::Gate). VITE_API_URL is empty in
 * production (same origin).
 */
const FeatureFlagsForm = () => {
  const [getUrl] = useMutation(AdminFlagsUrlDocument)
  const formMethods = useForm<FormValues>({ defaultValues: { password: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const onSubmit: SubmitHandler<FormValues> = ({ password }) =>
    getUrl({ variables: { password } })
      .then(({ data }) => {
        if (data?.adminFlagsUrl) window.location.assign(`${import.meta.env.VITE_API_URL ?? ""}${data.adminFlagsUrl}`)
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't open feature flags"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<FormValues>
          label="Your password"
          fieldName="password"
          type="password"
          autoComplete="current-password"
          icon={<LockClosedIcon />}
          errorMessage="Enter your password to continue"
          required
        />
        <FormActions submitLabel="Open feature flags" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default FeatureFlagsForm
