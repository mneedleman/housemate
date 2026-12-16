import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, useController, useForm, useWatch } from "react-hook-form"
import { Pressable, Text, View } from "react-native"
import { CreatePauseDocument, EditPauseDocument, HouseholdsDocument, type PauseFragment } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import FormDate from "../forms/FormDate"
import { useFieldStyles } from "../forms/fieldStyles"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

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
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const household = data?.households?.find((h) => h.id === (householdId ?? currentUser?.householdId))
  const [createPause] = useMutation(CreatePauseDocument, { refetchQueries: REFETCH })
  const [editPause] = useMutation(EditPauseDocument, { refetchQueries: REFETCH })
  const formMethods = useForm<Values>({
    defaultValues: { who, startsOn: pause?.startsOn ?? startsOn, endsOn: pause?.endsOn ?? endsOn },
  })
  const { handleSubmit, control, formState: { isSubmitting } } = formMethods
  const { field: whoField } = useController({ control, name: "who" })
  const { close } = useModal()
  const chosen = useWatch({ control, name: "who" })
  const forHousehold = pause ? !!pause.household : chosen === "household"

  const submit = handleSubmit(({ who, startsOn, endsOn }) => {
    const saved = pause
      ? editPause({ variables: { id: pause.id, startsOn, endsOn } })
      : createPause({ variables: { startsOn, endsOn, householdId: who === "household" ? household?.id : null } })

    return saved
      .then(() => {
        toast.success(pause ? "Pause updated" : "Paused. Tasks due while you're away move to when you're back")
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't save that pause"))
  })

  const choices = household ? ([
    ["me", "Just me", "Your tasks, in every household. Ones you share stay active for the others, and your turns pass to the next person."],
    ["household", `Everyone in ${household.name}`, "Every task there, for everyone."],
  ] as const) : []

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        {!pause && household && (
          <View>
            <Text style={fieldStyles.label}>Who&apos;s away?</Text>
            <View style={styles.choices} accessibilityRole="radiogroup">
              {choices.map(([value, label, help]) => {
                const selected = whoField.value === value
                return (
                  <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }}
                    onPress={() => whoField.onChange(value)} style={[styles.choice, selected && styles.choiceOn]}>
                    <Text style={styles.choiceLabel}>{label}</Text>
                    <Text style={styles.muted}>{help}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        )}
        <FormDate<Values> name="startsOn" label="From" errorMessage="When do you leave?" required allowPast={!!pause} />
        <FormDate<Values>
          name="endsOn"
          label="Until (your last day away)"
          errorMessage="When's your last day away?"
          required
          validate={(value, { startsOn }) => {
            if (!value || !startsOn) return true
            if (value < startsOn) return "Can't be before you leave"
            const days = (new Date(String(value)).getTime() - new Date(String(startsOn)).getTime()) / 86_400_000 + 1
            return days <= MAX_DAYS || `Pauses can be up to ${MAX_DAYS} days`
          }}
        />
        <Text style={styles.muted}>
          {forHousehold
            ? "Nobody gets reminders about the household's tasks meanwhile. Leftovers still remind you when they expire."
            : "You won't get reminders meanwhile."}
        </Text>
        <FormActions submitLabel={pause ? "Save" : "Pause"} submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  choices: { gap: 8 },
  choice: { gap: 2, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 },
  choiceOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  choiceLabel: { ...text.sm, fontWeight: "500", color: colors.ink },
  muted: { ...text.sm, color: colors.muted },
}))

export default PauseForm
