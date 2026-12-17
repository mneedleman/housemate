import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { type FieldError, FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import {
  type CareTripFragment,
  CreateCareTripDocument,
  CreatePauseDocument,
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
import { useAuth } from "../auth/authContext"
import Avatar from "../ui/Avatar"
import PetAvatar from "./PetAvatar"

type Values = {
  sitterName: string
  sitterPhone: string
  startsOn: string
  endsOn: string
  message: string
  petIds: string[]
  childIds: string[]
  /** Planning one: pause the household's tasks for the same dates */
  pauseTasks: boolean
}

type Props = {
  pets: PetFragment[]
  /** The household's kids, for a babysitter */
  kids?: { id: string, name: string }[]
  /** Editing this trip; otherwise planning a new one */
  trip?: CareTripFragment
  /** Planning babysitting: starts with the kids chosen rather than the pets */
  forKids?: boolean
}

const chipClass = cn(
  "flex items-center gap-2 rounded-xl border border-line py-1.5 pr-3 pl-1.5 text-sm font-medium transition-colors",
  "peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-soft-ink peer-focus-visible:ring-4 peer-focus-visible:ring-accent/15"
)

/** Who's looking after which pets and kids, and when. */
const PlanTripForm = ({ pets, kids = [], trip, forKids }: Props) => {
  const [createTrip] = useMutation(CreateCareTripDocument)
  const [editTrip] = useMutation(EditCareTripDocument)
  const [createPause] = useMutation(CreatePauseDocument, { refetchQueries: ["pauses", "timelineItems"] })
  const formMethods = useForm<Values>({
    defaultValues: {
      sitterName: trip?.sitterName ?? "",
      sitterPhone: trip?.sitterPhone ?? "",
      startsOn: trip?.startsOn ?? "",
      endsOn: trip?.endsOn ?? "",
      message: trip?.message ?? "",
      // Usually it's all of them
      petIds: trip ? trip.pets.map((p) => p.id) : forKids ? [] : pets.map((p) => p.id),
      childIds: trip ? trip.children.map((k) => k.id) : forKids ? kids.map((k) => k.id) : [],
      pauseTasks: false,
    },
  })
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = formMethods
  // A pet, a kid, or both
  const someone = () => getValues("petIds").length + getValues("childIds").length > 0 || "Choose at least one"
  const { close } = useModal()
  const { currentUser } = useAuth()

  const onSubmit: SubmitHandler<Values> = ({ pauseTasks, ...values }) => {
    // Kids are only sent when there are any to choose from, so a pet sitter's trip keeps its kids (none)
    const { childIds, ...rest } = values
    const variables = { ...rest, ...(kids.length ? { childIds } : {}), sitterPhone: values.sitterPhone || null, message: values.message || null }
    const saved = trip
      ? editTrip({ variables: { id: trip.id, ...variables } })
      : createTrip({ variables, refetchQueries: ["careTrip"] })

    return saved
      .then(async () => {
        toast.success(trip ? "Trip updated" : `Trip planned. Copy the care sheet link for ${values.sitterName}`)
        // Trips are planned in the current household, so the pause is for that one
        if (!trip && pauseTasks) {
          await createPause({ variables: { startsOn: values.startsOn, endsOn: values.endsOn, householdId: currentUser?.householdId } })
            .then(() => toast.success("Tasks paused for those dates too"))
            .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? `Couldn't pause tasks: ${error.message}` : "Couldn't pause tasks"))
        }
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

        {kids.length > 0 && (
          <fieldset>
            <Label label="Which kids?" />
            <div className="flex flex-wrap gap-2">
              {kids.map(({ id, name }) => (
                <label key={id} className="cursor-pointer">
                  <input type="checkbox" value={id} {...register("childIds", { validate: someone })} className="peer sr-only" />
                  <span className={chipClass}>
                    <Avatar name={name} size="sm" />
                    {name}
                  </span>
                </label>
              ))}
            </div>
            <Error errorField={errors.childIds as FieldError | undefined} />
          </fieldset>
        )}
        {pets.length > 0 && (
          <fieldset>
            <Label label="Which pets?" />
            <div className="flex flex-wrap gap-2">
              {pets.map(({ id, name, species }) => (
                <label key={id} className="cursor-pointer">
                  <input type="checkbox" value={id} {...register("petIds", { validate: someone })} className="peer sr-only" />
                  <span className={chipClass}>
                    <PetAvatar species={species} size="sm" />
                    {name}
                  </span>
                </label>
              ))}
            </div>
            <Error errorField={errors.petIds as FieldError | undefined} />
          </fieldset>
        )}

        <TextAreaInput<Values>
          label="A note for them (optional)"
          placeholder="Thanks so much! Help yourself to anything in the fridge."
          fieldName="message"
        />
        {!trip && !forKids && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" {...register("pauseTasks")} className="mt-0.5 h-4 w-4 accent-accent" />
            <span>
              <span className="font-medium">Pause the household's tasks for these dates too</span>
              <span className="block text-muted">Tasks due while you're away move to when you're back, with no reminders.</span>
            </span>
          </label>
        )}
        <FormActions submitLabel={trip ? "Save" : "Plan trip"} submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default PlanTripForm
