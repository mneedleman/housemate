import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { type ChildFragment, EditChildDocument } from "src/__generated__/types"
import { useMinDate } from "src/utils/dateUtils"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"

type Values = { name: string, birthday: string, allergies: string, needsApproval: boolean }

const EditKidForm = ({ kid, householdId }: { kid: ChildFragment, householdId?: string | null }) => {
  const [editChild] = useMutation(EditChildDocument)
  const today = useMinDate()
  const formMethods = useForm<Values>({
    defaultValues: { name: kid.name, birthday: kid.birthday ?? "", allergies: kid.allergies ?? "", needsApproval: kid.needsApproval },
  })
  const { register, handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = ({ name, birthday, allergies, needsApproval }) =>
    editChild({ variables: { id: kid.id, householdId, name, birthday: birthday || null, allergies, needsApproval } })
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't save that"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<Values> label="Name" fieldName="name" errorMessage="Add their name" maxLength={100} required />
        <FormInput<Values> label="Birthday (optional)" fieldName="birthday" type="date" allowPast max={today} />
        <FormInput<Values> label="Allergies (optional)" placeholder="Peanuts, tree nuts" fieldName="allergies" maxLength={500} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" {...register("needsApproval")} className="mt-0.5 h-4 w-4 accent-accent" />
          <span>
            <span className="font-medium">Check their tasks before they count</span>
            <span className="block text-muted">Otherwise a task they tick off is marked done straight away.</span>
          </span>
        </label>
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default EditKidForm
