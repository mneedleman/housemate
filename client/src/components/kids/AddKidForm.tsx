import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { useNavigate } from "react-router"
import { toast } from "react-toastify"
import { AddChildDocument, HouseholdsDocument } from "src/__generated__/types"
import { useMinDate } from "src/utils/dateUtils"
import { firstName } from "src/utils/stringUtils"
import { useAuth } from "../auth/authContext"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Label from "../forms/Label"
import { useModal } from "../modal/modalContext"

type Values = {
  name: string
  birthday: string
  needsApproval: boolean
  guardianIds: string[]
}

/** Adds a kid to the current household. They don't get an account: they use a parent's device. */
const AddKidForm = () => {
  const [addChild] = useMutation(AddChildDocument)
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const today = useMinDate()
  const household = data?.households?.find((h) => h.id === currentUser?.householdId)
  const otherAdults = (household?.users ?? []).filter((member) => !member.isChild && member.id !== currentUser?.id)
  const formMethods = useForm<Values>({ defaultValues: { name: "", birthday: "", needsApproval: true, guardianIds: [] } })
  const { register, handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const navigate = useNavigate()

  const onSubmit: SubmitHandler<Values> = ({ name, birthday, needsApproval, guardianIds }) =>
    addChild({
      variables: { name, birthday: birthday || null, needsApproval, guardianIds },
      refetchQueries: ["children", "households"],
    })
      .then(({ data }) => {
        toast.success(`${name} added`)
        close()
        if (data?.addChild) navigate(`/kids/${data.addChild.id}`)
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't add them"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<Values> label="Name" placeholder="Sam" fieldName="name" errorMessage="Add their name" maxLength={100} required />
        <FormInput<Values> label="Birthday (optional)" fieldName="birthday" type="date" allowPast max={today} />
        {otherAdults.length > 0 && (
          <fieldset>
            <Label label="Who else is their parent here?" />
            <p className="mb-2 text-xs text-muted">Parents hear about their tasks, and change their profile.</p>
            <div className="flex flex-col gap-2">
              {otherAdults.map((adult) => (
                <label key={adult.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" value={adult.id} {...register("guardianIds")} className="h-4 w-4 accent-accent" />
                  {firstName(adult.name) || adult.email}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" {...register("needsApproval")} className="mt-0.5 h-4 w-4 accent-accent" />
          <span>
            <span className="font-medium">Check their tasks before they count</span>
            <span className="block text-muted">When they tick something off, a grown-up approves it or sends it back.</span>
          </span>
        </label>
        <FormActions submitLabel="Add kid" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default AddKidForm
