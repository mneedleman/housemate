import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm, useWatch } from "react-hook-form"
import { toast } from "react-toastify"
import { CreatePauseDocument, EditPauseDocument, HouseholdsDocument, type PauseFragment } from "src/__generated__/types"
import { cn } from "src/utils/cn"
import { useAuth } from "../auth/authContext"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Label from "../forms/Label"
import { useModal } from "../modal/modalContext"

type Values = {
  who: "me" | "household"
  startsOn: string
  endsOn: string
}

type Props = {
  /** Changing this pause's dates; otherwise planning a new one */
  pause?: PauseFragment
  /** Who it's for to start with, when planning one */
  who?: Values["who"]
  /** The household it can be for; the current one if not given */
  householdId?: string
  /** Dates to start with, as from a pet trip */
  startsOn?: string
  endsOn?: string
}

const MAX_DAYS = 92

const REFETCH = ["pauses", "timelineItems"]

/**
 * Time away: for you (your tasks in every household), or everyone in your current household.
 * Due dates in it move to the first one after it, and there are no reminders for them meanwhile.
 */
const PauseForm = ({ pause, who = "me", householdId, startsOn = "", endsOn = "" }: Props) => {
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const household = data?.households?.find((h) => h.id === (householdId ?? currentUser?.householdId))
  const [createPause] = useMutation(CreatePauseDocument, { refetchQueries: REFETCH })
  const [editPause] = useMutation(EditPauseDocument, { refetchQueries: REFETCH })
  const formMethods = useForm<Values>({
    defaultValues: { who, startsOn: pause?.startsOn ?? startsOn, endsOn: pause?.endsOn ?? endsOn },
  })
  const { register, handleSubmit, control, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const chosen = useWatch({ control, name: "who" })
  const forHousehold = pause ? !!pause.household : chosen === "household"

  const onSubmit: SubmitHandler<Values> = ({ who, startsOn, endsOn }) => {
    const saved = pause
      ? editPause({ variables: { id: pause.id, startsOn, endsOn } })
      : createPause({ variables: { startsOn, endsOn, householdId: who === "household" ? household?.id : null } })

    return saved
      .then(() => {
        toast.success(pause ? "Pause updated" : "Paused. Tasks due while you're away move to when you're back")
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't save that pause"))
  }

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {!pause && household && (
          <fieldset>
            <Label label="Who's away?" />
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                ["me", "Just me", "Your tasks, in every household. Ones you share stay active for the others, and your turns pass to the next person."],
                ["household", `Everyone in ${household.name}`, "Every task there, for everyone."],
              ] as const).map(([value, label, help]) => (
                <label key={value} className="cursor-pointer">
                  <input type="radio" value={value} {...register("who")} className="peer sr-only" />
                  <span
                    className={cn(
                      "flex h-full flex-col gap-0.5 rounded-xl border border-line p-3 text-sm transition-colors",
                      "peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-4 peer-focus-visible:ring-accent/15",
                    )}
                  >
                    <span className="font-medium">{label}</span>
                    <span className="text-muted">{help}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput<Values>
            label="From"
            fieldName="startsOn"
            type="date"
            errorMessage="When do you leave?"
            required
            allowPast={!!pause}
          />
          <FormInput<Values>
            label="Until (your last day away)"
            fieldName="endsOn"
            type="date"
            errorMessage="When's your last day away?"
            required
            validate={(value, { startsOn }) => {
              if (!value || !startsOn) return true
              if (value < startsOn) return "Can't be before you leave"
              const days = (new Date(String(value)).getTime() - new Date(String(startsOn)).getTime()) / 86_400_000 + 1
              return days <= MAX_DAYS || `Pauses can be up to ${MAX_DAYS} days`
            }}
          />
        </div>
        <p className="text-sm text-muted">
          {forHousehold
            ? "Nobody gets reminders about the household's tasks meanwhile. Leftovers still remind you when they expire."
            : "You won't get reminders meanwhile."}
        </p>
        <FormActions submitLabel={pause ? "Save" : "Pause"} submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default PauseForm
