import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { UpdateSettingsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

type FormValues = { name: string }

/** The response updates currentUser in the cache, so the new name shows straight away. */
const ChangeNameForm = () => {
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const { currentUser } = useAuth()
  const { close } = useModal()
  const formMethods = useForm<FormValues>({ defaultValues: { name: currentUser?.name ?? "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(({ name }) =>
    updateSettings({ variables: { name: name.trim() } })
      .then(() => {
        toast.success("Name changed")
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't change your name")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<FormValues>
          name="name"
          label="Name"
          icon="Person"
          placeholder="Alex Rivera"
          autoComplete="name"
          textContentType="name"
          maxLength={100}
          errorMessage="Enter your name"
          validate={(value) => String(value ?? "").trim().length > 0 || "Enter your name"}
          returnKeyType="done"
          onSubmitEditing={() => submit()}
          required
        />
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default ChangeNameForm
