import { useMutation } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { CreatePetDocument } from "@/__generated__/types"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import PetFields from "./PetFields"
import { cleanPetValues, type PetValues } from "./petUtils"

const CreatePetForm = () => {
  const [createPet] = useMutation(CreatePetDocument)
  const formMethods = useForm<PetValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const router = useRouter()

  // Straight to their page, where feeding, meds and contacts are filled in
  const submit = handleSubmit((values) =>
    createPet({ variables: cleanPetValues({ ...values, name: values.name.trim() }), refetchQueries: ["pets"] })
      .then(({ data }) => {
        toast.success(`${values.name} added`)
        close()
        if (data?.createPet) router.navigate(`/pets/${data.createPet.id}`)
      })
      .catch(() => toast.error("Couldn't add that pet")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <PetFields />
        <FormActions submitLabel="Add pet" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default CreatePetForm
