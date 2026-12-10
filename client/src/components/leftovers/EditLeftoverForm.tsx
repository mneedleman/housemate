import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { EditLeftoverDocument, type EditLeftoverMutationVariables, type LeftoverFragment } from "src/__generated__/types"
import { fromDateInput, toDateInput } from "src/utils/dateUtils"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import LeftoverFields from "./LeftoverFields"

const EditLeftoverForm = ({ leftover }: { leftover: LeftoverFragment }) => {
  const [editLeftover] = useMutation(EditLeftoverDocument)
  const { close } = useModal()
  const formMethods = useForm<EditLeftoverMutationVariables>({
    defaultValues: {
      id: leftover.id,
      name: leftover.name,
      trashBy: toDateInput(leftover.trashBy),
      useBy: toDateInput(leftover.useBy),
      allergens: leftover.allergens ?? "",
    },
  })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  // The response updates this leftover in the cache, so every list showing it refreshes
  const onSubmit: SubmitHandler<EditLeftoverMutationVariables> = (data) =>
    editLeftover({
      variables: {
        ...data,
        id: leftover.id,
        trashBy: fromDateInput(data.trashBy) ?? data.trashBy,
        // Cleared fields are sent as null so they're removed, not left as they were
        useBy: fromDateInput(data.useBy) ?? null,
        allergens: data.allergens?.trim() || null,
      },
    }).then(() => {
      toast.success("Leftover updated")
      close()
    }).catch(() => toast.error("Couldn't save your changes"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <LeftoverFields />
        <FormActions submitLabel="Save changes" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default EditLeftoverForm
