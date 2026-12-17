import { useMutation } from "@apollo/client/react"
import { FormProvider, useController, useForm, useWatch } from "react-hook-form"
import { Pressable, Text, View } from "react-native"
import { type ChildFragment, SetChildCustodyDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import { WEEKDAYS, weekdayName } from "@/utils/dateUtils"
import FieldError from "../forms/FieldError"
import { useFieldStyles } from "../forms/fieldStyles"
import FormActions from "../forms/FormActions"
import FormDate from "../forms/FormDate"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import { errorText } from "./kidUtils"

type Pattern = "always" | "alternate_weeks" | "weekdays"
type Values = { pattern: Pattern, startsOn: string, weekdays: number[] }

const PATTERNS: { value: Pattern, label: string, description: string }[] = [
  { value: "always", label: "Always here", description: "They live here full time." },
  { value: "alternate_weeks", label: "Every other week", description: "A week here, a week at their other home." },
  { value: "weekdays", label: "Set days each week", description: "The same days every week, like Mon–Wed." },
]

const DayPicker = () => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { field, fieldState } = useController<Values, "weekdays">({
    name: "weekdays",
    rules: { validate: (days) => (days.length > 0 && days.length < 7) || "Pick some days, but not all" },
  })
  const days: number[] = field.value
  return (
    <View>
      <Text style={fieldStyles.label}>Days they&apos;re here</Text>
      <View style={styles.days}>
        {WEEKDAYS.map((day) => {
          const on = days.includes(day)
          return (
            <Pressable key={day} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={weekdayName(day, "long")}
              onPress={() => field.onChange(on ? days.filter((d) => d !== day) : [...days, day])}
              style={[styles.day, on && styles.on]}>
              <Text style={[styles.dayText, on && styles.onText]}>{weekdayName(day)}</Text>
            </Pressable>
          )
        })}
      </View>
      <FieldError message={fieldState.error?.message} />
    </View>
  )
}

/** When a kid who splits their time between homes is in this one. */
const CustodyForm = ({ kid, householdId, householdName }: { kid: ChildFragment, householdId: string, householdName: string }) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const [setCustody] = useMutation(SetChildCustodyDocument, { refetchQueries: ["timelineItems", "childTasks"] })
  const custody = kid.custody
  const formMethods = useForm<Values>({
    defaultValues: {
      pattern: custody?.pattern ?? "always",
      startsOn: custody?.startsOn ?? "",
      weekdays: custody?.weekdays ?? [],
    },
  })
  const { handleSubmit, control, setValue, formState: { isSubmitting } } = formMethods
  const pattern = useWatch({ control, name: "pattern" })
  const { close } = useModal()

  const submit = handleSubmit(({ pattern, startsOn, weekdays }) =>
    setCustody({
      variables: {
        id: kid.id,
        householdId,
        custody: pattern === "always" ? null
          : pattern === "alternate_weeks" ? { pattern, startsOn }
          : { pattern, weekdays },
      },
    })
      .then(() => {
        toast.success("Saved. Their tasks here now fit around it.")
        close()
      })
      .catch((error) => toast.error(errorText(error, "Couldn't save that"))))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <View style={styles.options} accessibilityRole="radiogroup">
          <Text style={fieldStyles.label}>When is {kid.name} at {householdName}?</Text>
          {PATTERNS.map((option) => {
            const on = option.value === pattern
            return (
              <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: on }}
                onPress={() => setValue("pattern", option.value)} style={[styles.option, on && styles.on]}>
                <Text style={[styles.optionTitle, on && styles.onText]}>{option.label}</Text>
                <Text style={styles.muted}>{option.description}</Text>
              </Pressable>
            )
          })}
        </View>
        {pattern === "alternate_weeks" && (
          <FormDate<Values> name="startsOn" label="The first day of a week they're here"
            description="Usually the handover day. Any week will do, past or future." allowPast errorMessage="Pick a day" required />
        )}
        {pattern === "weekdays" && <DayPicker />}
        <Text style={styles.hint}>
          While they&apos;re away, their own tasks here aren&apos;t due and send no reminders, and their turns pass to the next person.
        </Text>
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  options: { gap: 8 },
  option: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 },
  on: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  onText: { color: colors.accentSoftInk },
  optionTitle: { ...text.sm, fontWeight: "500", color: colors.ink },
  muted: { ...text.sm, color: colors.muted },
  hint: { ...text.xs, color: colors.muted },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  day: { minWidth: 46, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 8 },
  dayText: { ...text.sm, fontWeight: "500", color: colors.ink },
}))

export default CustodyForm
