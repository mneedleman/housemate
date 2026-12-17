import { useMutation, useQuery } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { Text, View } from "react-native"
import { AddChildDocument, HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import { toDateInput } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"
import { useFieldStyles } from "../forms/fieldStyles"
import FormActions from "../forms/FormActions"
import FormDate from "../forms/FormDate"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Checkbox from "../ui/Checkbox"
import { errorText } from "./kidUtils"

type Values = {
  name: string
  birthday: string
  needsApproval: boolean
  guardianIds: string[]
}

/** Adds a kid to the current household. They don't get an account: they use a parent's phone. */
const AddKidForm = () => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const [addChild] = useMutation(AddChildDocument)
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const household = data?.households?.find((h) => h.id === currentUser?.householdId)
  const otherAdults = (household?.users ?? []).filter((member) => !member.isChild && member.id !== currentUser?.id)
  const formMethods = useForm<Values>({ defaultValues: { name: "", birthday: "", needsApproval: true, guardianIds: [] } })
  const { handleSubmit, setValue, control, formState: { isSubmitting } } = formMethods
  const [needsApproval, guardianIds] = useWatch({ control, name: ["needsApproval", "guardianIds"] })
  const { close } = useModal()
  const router = useRouter()

  const submit = handleSubmit(({ name, birthday, needsApproval, guardianIds }) =>
    addChild({
      variables: { name: name.trim(), birthday: birthday || null, needsApproval, guardianIds },
      refetchQueries: ["children", "households"],
    })
      .then(({ data }) => {
        toast.success(`${name.trim()} added`)
        close()
        if (data?.addChild) router.navigate(`/kids/${data.addChild.id}`)
      })
      .catch((error) => toast.error(errorText(error, "Couldn't add them"))))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <FormInput<Values> name="name" label="Name" placeholder="Sam" errorMessage="Add their name" maxLength={100} required />
        <FormDate<Values> name="birthday" label="Birthday (optional)" allowPast max={toDateInput(new Date())} />
        {otherAdults.length > 0 && (
          <View>
            <Text style={fieldStyles.label}>Who else is their parent here?</Text>
            <Text style={fieldStyles.description}>Parents hear about their tasks, and change their profile.</Text>
            {otherAdults.map((adult) => {
              const on = guardianIds.includes(adult.id)
              return (
                <Checkbox key={adult.id} checked={on} label={firstName(adult.name) || adult.email}
                  onChange={() => setValue("guardianIds", on ? guardianIds.filter((id) => id !== adult.id) : [...guardianIds, adult.id])} />
              )
            })}
          </View>
        )}
        <Checkbox
          checked={needsApproval}
          onChange={(on) => setValue("needsApproval", on)}
          label={<Text style={styles.strong}>Check their tasks before they count</Text>}
          detail="When they tick something off, a grown-up approves it or sends it back."
        />
        <FormActions submitLabel="Add kid" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  strong: { ...text.sm, fontWeight: "500", color: colors.ink },
}))

export default AddKidForm
