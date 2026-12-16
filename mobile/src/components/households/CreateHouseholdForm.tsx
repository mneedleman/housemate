import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useController, useForm } from "react-hook-form"
import { View } from "react-native"
import { CreateHouseholdDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Checkbox from "../ui/Checkbox"

type FormValues = { name: string, makeCurrent: boolean }

const CreateHouseholdForm = () => {
  const [createHousehold] = useMutation(CreateHouseholdDocument)
  const { currentUser } = useAuth()
  const { close } = useModal()
  // Someone without a current household can't add tasks or leftovers yet, so default to switching
  const formMethods = useForm<FormValues>({ defaultValues: { name: "", makeCurrent: !currentUser?.householdId } })
  const { handleSubmit, control, formState: { isSubmitting } } = formMethods
  const { field: makeCurrentField } = useController({ control, name: "makeCurrent" })

  const submit = handleSubmit(({ name, makeCurrent }) =>
    createHousehold({
      variables: { name, makeCurrent },
      // Switching changes whose tasks and leftovers you see, and moves the "Current" badge
      refetchQueries: makeCurrent ? ["households", "currentUser", "timelineItems", "leftovers"] : ["households"],
    }).then(() => {
      toast.success(makeCurrent ? `Switched to ${name.trim()}` : `${name.trim()} created`)
      close()
    }).catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't create that household")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<FormValues> name="name" label="Name" placeholder="The Beach House" maxLength={100} errorMessage="Give it a name"
          validate={(value) => String(value ?? "").trim().length > 0 || "Give it a name"} required />
        <Checkbox
          checked={makeCurrentField.value}
          onChange={makeCurrentField.onChange}
          label="Switch to this household"
          detail="Your timeline and leftovers will show this household's items."
        />
        <FormActions submitLabel="Create household" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default CreateHouseholdForm
