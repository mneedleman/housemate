import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { PersonIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { UpdateSettingsDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { useAuth } from "./authContext"

type FormValues = { name: string }

/** The response updates currentUser in the cache, so the new name shows straight away. */
const ChangeNameForm = () => {
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const { currentUser } = useAuth()
  const { close } = useModal()
  const formMethods = useForm<FormValues>({ defaultValues: { name: currentUser?.name ?? "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const onSubmit: SubmitHandler<FormValues> = ({ name }) =>
    updateSettings({ variables: { name: name.trim() } })
      .then(() => {
        toast.success("Name changed")
        close()
      })
      .catch((error) =>
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't change your name")
      )

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<FormValues>
          label="Name"
          fieldName="name"
          autoComplete="name"
          placeholder="Alex Rivera"
          icon={<PersonIcon />}
          errorMessage="Enter your name"
          validate={(value) => String(value ?? "").trim().length > 0 || "Enter your name"}
          maxLength={100}
          required
        />
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default ChangeNameForm
