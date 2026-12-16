import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { EditPetDocument, type PetFragment } from "@/__generated__/types"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import PetFields from "./PetFields"
import { cleanPetValues, type PetValues } from "./petUtils"

/** The pet's name and details; its care lists are edited section by section (EditCareListForm) */
const EditPetForm = ({ pet }: { pet: PetFragment }) => {
  const [editPet] = useMutation(EditPetDocument)
  const { id, name, species, breed, birthday, weight, allergies, microchip } = pet
  const formMethods = useForm<PetValues>({ defaultValues: { name, species, breed, birthday, weight, allergies, microchip } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const submit = handleSubmit((values) =>
    editPet({ variables: { id, ...cleanPetValues(values) } })
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch(() => toast.error("Couldn't save those changes")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <PetFields />
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default EditPetForm
