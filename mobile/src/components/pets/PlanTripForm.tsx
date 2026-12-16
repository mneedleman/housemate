import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useController, useForm, useWatch } from "react-hook-form"
import { Pressable, Text, View } from "react-native"
import { type CareTripFragment, CreateCareTripDocument, CreatePauseDocument, EditCareTripDocument, type PetFragment } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FieldError from "../forms/FieldError"
import FormActions from "../forms/FormActions"
import FormDate from "../forms/FormDate"
import FormInput from "../forms/FormInput"
import { useFieldStyles } from "../forms/fieldStyles"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Checkbox from "../ui/Checkbox"
import PetAvatar from "./PetAvatar"

type Values = {
  sitterName: string
  sitterPhone: string
  startsOn: string
  endsOn: string
  message: string
  petIds: string[]
  /** Planning one: pause the household's tasks for the same dates */
  pauseTasks: boolean
}

type Props = {
  pets: PetFragment[]
  /** Editing this trip; otherwise planning a new one */
  trip?: CareTripFragment
}

/** Which pets, as chips to tick */
const PetPicker = ({ pets }: { pets: PetFragment[] }) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { field, fieldState } = useController<Values, "petIds">({
    name: "petIds",
    rules: { validate: (ids) => ids.length > 0 || "Choose at least one" },
  })
  const ids: string[] = field.value
  return (
    <View>
      <Text style={fieldStyles.label}>Which pets?</Text>
      <View style={styles.chips}>
        {pets.map(({ id, name, species }) => {
          const on = ids.includes(id)
          return (
            <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              onPress={() => field.onChange(on ? ids.filter((other) => other !== id) : [...ids, id])}
              style={[styles.chip, on && styles.chipOn]}>
              <PetAvatar species={species} size="sm" />
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{name}</Text>
            </Pressable>
          )
        })}
      </View>
      <FieldError message={fieldState.error?.message} />
    </View>
  )
}

/** Who's looking after which pets, and when */
const PlanTripForm = ({ pets, trip }: Props) => {
  const styles = useStyles()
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
      petIds: trip ? trip.pets.map((p) => p.id) : pets.map((p) => p.id),
      pauseTasks: false,
    },
  })
  const { handleSubmit, control, setValue, formState: { isSubmitting } } = formMethods
  const pauseTasks = useWatch({ control, name: "pauseTasks" })
  const { close } = useModal()
  const { currentUser } = useAuth()

  const submit = handleSubmit(({ pauseTasks, ...values }) => {
    const variables = { ...values, sitterName: values.sitterName.trim(), sitterPhone: values.sitterPhone || null, message: values.message || null }
    const saved = trip
      ? editTrip({ variables: { id: trip.id, ...variables } })
      : createTrip({ variables, refetchQueries: ["careTrip"] })

    return saved
      .then(async () => {
        toast.success(trip ? "Trip updated" : `Trip planned. Copy the care sheet link for ${variables.sitterName}`)
        // Trips are planned in the current household, so the pause is for that one
        if (!trip && pauseTasks) {
          await createPause({ variables: { startsOn: values.startsOn, endsOn: values.endsOn, householdId: currentUser?.householdId } })
            .then(() => toast.success("Tasks paused for those dates too"))
            .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? `Couldn't pause tasks: ${error.message}` : "Couldn't pause tasks"))
        }
        close()
      })
      .catch(() => toast.error(trip ? "Couldn't update the trip" : "Couldn't plan that trip"))
  })

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <FormInput<Values> name="sitterName" label="Who's looking after them?" placeholder="Jamie Chen" errorMessage="Add their name" maxLength={100} required />
        <FormInput<Values> name="sitterPhone" label="Their phone (optional)" placeholder="(555) 402-7718" keyboardType="phone-pad"
          textContentType="telephoneNumber" maxLength={40} />
        <FormDate<Values> name="startsOn" label="From" errorMessage="When do you leave?" required allowPast={!!trip} />
        <FormDate<Values> name="endsOn" label="Until" errorMessage="When are you back?" required
          validate={(value, { startsOn }) => !value || !startsOn || value >= startsOn || "Can't be before you leave"} />
        <PetPicker pets={pets} />
        <FormInput<Values> name="message" label="A note for them (optional)" multiline
          placeholder="Thanks so much! Help yourself to anything in the fridge." />
        {!trip && (
          <Checkbox
            checked={pauseTasks}
            onChange={(on) => setValue("pauseTasks", on)}
            label={<Text style={styles.strong}>Pause the household&apos;s tasks for these dates too</Text>}
            detail="Tasks due while you're away move to when you're back, with no reminders."
          />
        )}
        <FormActions submitLabel={trip ? "Save" : "Plan trip"} submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    paddingVertical: 6, paddingLeft: 6, paddingRight: 12,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { ...text.sm, fontWeight: "500", color: colors.ink },
  chipTextOn: { color: colors.accentSoftInk },
  strong: { ...text.sm, fontWeight: "500", color: colors.ink },
}))

export default PlanTripForm
