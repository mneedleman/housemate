import { useMutation } from "@apollo/client/react"
import { type FieldError, FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import {
  type CareTripFragment,
  CreateCareTripDocument,
  EditCareTripDocument,
  type PetFragment,
} from "src/__generated__/types"
import { cn } from "src/utils/cn"
import Error from "../forms/Error"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Label from "../forms/Label"
import TextAreaInput from "../forms/TextAreaInput"
import { useModal } from "../modal/modalContext"
import PetAvatar from "./PetAvatar"

type Values = {
  sitterName: string
  sitterPhone: string
  startsOn: string
  endsOn: string
  message: string
  petIds: string[]
}

type Props = {
  pets: PetFragment[]
  /** Editing this trip; otherwise planning a new one */
  trip?: CareTripFragment
}

/** Who's looking after which pets, and when. */
const PlanTripForm = ({ pets, trip }: Props) => {
  const [createTrip] = useMutation(CreateCareTripDocument)
  const [editTrip] = useMutation(EditCareTripDocument)
  const formMethods = useForm<Values>({
    defaultValues: {
      sitterName: trip?.sitterName ?? "",
      sitterPhone: trip?.sitterPhone ?? "",
      startsOn: trip?.startsOn ?? "",
      endsOn: trip?.endsOn ?? "",
      message: trip?.message ?? "",
      // Usually it's all of them
      petIds: trip ? trip.pets.map((p) => p.id) : pets.map((p) => p.id),
    },
  })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = (values) => {
    const variables = { ...values, sitterPhone: values.sitterPhone || null, message: values.message || null }
    const saved = trip
      ? editTrip({ variables: { id: trip.id, ...variables } })
      : createTrip({ variables, refetchQueries: ["careTrip"] })

    return saved
      .then(() => {
        toast.success(trip ? "Trip updated" : `Trip planned. Copy the care sheet link for ${values.sitterName}`)
        close()
      })
      .catch(() => toast.error(trip ? "Couldn't update the trip" : "Couldn't plan that trip"))
  }

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput<Values> label="Who's looking after them?" placeholder="Jamie Chen" fieldName="sitterName" errorMessage="Add their name" maxLength={100} required />
          <FormInput<Values> label="Their phone (optional)" placeholder="(555) 402-7718" fieldName="sitterPhone" type="tel" maxLength={40} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput<Values> label="From" fieldName="startsOn" type="date" errorMessage="When do you leave?" required allowPast={!!trip} />
          <FormInput<Values>
            label="Until"
            fieldName="endsOn"
            type="date"
            errorMessage="When are you back?"
            required
            validate={(value, { startsOn }) => !value || !startsOn || value >= startsOn || "Can't be before you leave"}
          />
        </div>

        <fieldset>
          <Label label="Which pets?" />
          <div className="flex flex-wrap gap-2">
            {pets.map(({ id, name, species }) => (
              <label key={id} className="cursor-pointer">
                <input
                  type="checkbox"
                  value={id}
                  {...register("petIds", { validate: (ids) => ids.length > 0 || "Choose at least one" })}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex items-center gap-2 rounded-xl border border-line py-1.5 pr-3 pl-1.5 text-sm font-medium transition-colors",
                    "peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-soft-ink peer-focus-visible:ring-4 peer-focus-visible:ring-accent/15"
                  )}
                >
                  <PetAvatar species={species} size="sm" />
                  {name}
                </span>
              </label>
            ))}
          </div>
          <Error errorField={errors.petIds as FieldError | undefined} />
        </fieldset>

        <TextAreaInput<Values>
          label="A note for them (optional)"
          placeholder="Thanks so much! Help yourself to anything in the fridge."
          fieldName="message"
        />
        <FormActions submitLabel={trip ? "Save" : "Plan trip"} submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default PlanTripForm
