import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { EditPetDocument, type PetFragment } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import PetFields from "./PetFields"
import { cleanPetValues, type PetValues } from "./petUtils"

/** The pet's name and details; its care lists are edited section by section (EditCareListForm). */
const EditPetForm = ({ pet }: { pet: PetFragment }) => {
  const [editPet] = useMutation(EditPetDocument)
  const { id, name, species, breed, birthday, weight, allergies, microchip } = pet
  const formMethods = useForm<PetValues>({ defaultValues: { name, species, breed, birthday, weight, allergies, microchip } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<PetValues> = (values) =>
    editPet({ variables: { id, ...cleanPetValues(values) } })
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch(() => toast.error("Couldn't save those changes"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <PetFields />
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default EditPetForm
