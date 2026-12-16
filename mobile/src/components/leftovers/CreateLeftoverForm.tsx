import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { CreateLeftoverDocument, type CreateLeftoverMutationVariables } from "@/__generated__/types"
import { fromDateInput } from "@/utils/dateUtils"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import LeftoverFields from "./LeftoverFields"

const CreateLeftoverForm = () => {
  const [createLeftover] = useMutation(CreateLeftoverDocument)
  const formMethods = useForm<CreateLeftoverMutationVariables>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const submit = handleSubmit((data) =>
    createLeftover({
      variables: {
        ...data,
        allergens: data.allergens || undefined,
        // Required field (the form enforces it), so conversion always has a value to work with
        trashBy: fromDateInput(data.trashBy) ?? data.trashBy,
        useBy: fromDateInput(data.useBy),
      },
      refetchQueries: ["leftovers"],
    }).then(() => {
      toast.success("Leftover added")
      close()
    }).catch(() => toast.error("Couldn't add that leftover")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <LeftoverFields />
        <FormActions submitLabel="Add leftover" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default CreateLeftoverForm
