import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { useNavigate } from "react-router"
import { toast } from "react-toastify"
import { CreatePetDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import PetFields from "./PetFields"
import { cleanPetValues, type PetValues } from "./petUtils"

const CreatePetForm = () => {
  const [createPet] = useMutation(CreatePetDocument)
  const formMethods = useForm<PetValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const navigate = useNavigate()

  // Straight to their page, where feeding, meds and contacts are filled in
  const onSubmit: SubmitHandler<PetValues> = (values) =>
    createPet({ variables: cleanPetValues(values), refetchQueries: ["pets"] })
      .then(({ data }) => {
        toast.success(`${values.name} added`)
        close()
        if (data?.createPet) navigate(`/pets/${data.createPet.id}`)
      })
      .catch(() => toast.error("Couldn't add that pet"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <PetFields />
        <FormActions submitLabel="Add pet" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default CreatePetForm
