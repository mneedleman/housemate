import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm, useWatch } from "react-hook-form"
import { toast } from "react-toastify"
import { type ChildFragment, SetChildCustodyDocument } from "src/__generated__/types"
import { WEEKDAYS, weekdayName } from "src/utils/dateUtils"
import { cn } from "src/utils/cn"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Label from "../forms/Label"
import { useModal } from "../modal/modalContext"

type Values = { pattern: "always" | "alternate_weeks" | "weekdays", startsOn: string, weekdays: string[] }

const PATTERNS: { value: Values["pattern"], label: string, description: string }[] = [
  { value: "always", label: "Always here", description: "They live here full time." },
  { value: "alternate_weeks", label: "Every other week", description: "A week here, a week at their other home." },
  { value: "weekdays", label: "Set days each week", description: "The same days every week, like Mon–Wed." },
]

/** When a kid who splits their time between homes is in this one. */
const CustodyForm = ({ kid, householdId, householdName }: { kid: ChildFragment, householdId: string, householdName: string }) => {
  const [setCustody] = useMutation(SetChildCustodyDocument, { refetchQueries: ["timelineItems", "childTasks"] })
  const custody = kid.custody
  const formMethods = useForm<Values>({
    defaultValues: {
      pattern: custody?.pattern ?? "always",
      startsOn: custody?.startsOn ?? "",
      weekdays: (custody?.weekdays ?? []).map(String),
    },
  })
  const { register, handleSubmit, formState: { isSubmitting, errors } } = formMethods
  const pattern = useWatch({ control: formMethods.control, name: "pattern" })
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = ({ pattern, startsOn, weekdays }) =>
    setCustody({
      variables: {
        id: kid.id,
        householdId,
        custody: pattern === "always" ? null
          : pattern === "alternate_weeks" ? { pattern, startsOn }
          : { pattern, weekdays: weekdays.map(Number) },
      },
    })
      .then(() => {
        toast.success("Saved. Their tasks here now fit around it.")
        close()
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't save that"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <fieldset className="flex flex-col gap-2">
          <Label label={`When is ${kid.name} at ${householdName}?`} />
          {PATTERNS.map((option) => (
            <label key={option.value} className="flex cursor-pointer items-start gap-2 rounded-xl border border-line p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" value={option.value} {...register("pattern")} className="mt-0.5 h-4 w-4 accent-accent" />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-muted">{option.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {pattern === "alternate_weeks" && (
          <FormInput<Values>
            label="The first day of a week they're here"
            description="Usually the handover day. Any week will do, past or future."
            fieldName="startsOn"
            type="date"
            allowPast
            errorMessage="Pick a day"
            required
          />
        )}
        {pattern === "weekdays" && (
          <fieldset>
            <Label label="Days they're here" />
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => (
                <label key={day} className="cursor-pointer">
                  <input
                    type="checkbox"
                    value={String(day)}
                    {...register("weekdays", { validate: (days) => (days.length > 0 && days.length < 7) || "Pick some days, but not all" })}
                    className="peer sr-only"
                  />
                  <span className={cn(
                    "flex h-10 min-w-12 items-center justify-center rounded-xl border border-line px-2 text-sm font-medium",
                    "peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-soft-ink peer-focus-visible:ring-4 peer-focus-visible:ring-accent/15",
                  )}>
                    {weekdayName(day)}
                  </span>
                </label>
              ))}
            </div>
            {errors.weekdays && <p className="mt-1 text-xs text-danger">{errors.weekdays.message}</p>}
          </fieldset>
        )}
        <p className="text-xs text-muted">
          While they're away, their own tasks here aren't due and send no reminders, and their turns pass to the next person.
        </p>
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default CustodyForm
