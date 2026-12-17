import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { Text, View } from "react-native"
import { type ChildFragment, EditChildDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import { toDateInput } from "@/utils/dateUtils"
import FormActions from "../forms/FormActions"
import FormDate from "../forms/FormDate"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Checkbox from "../ui/Checkbox"
import { errorText } from "./kidUtils"

type Values = { name: string, birthday: string, allergies: string, needsApproval: boolean }

const EditKidForm = ({ kid, householdId }: { kid: ChildFragment, householdId?: string | null }) => {
  const styles = useStyles()
  const [editChild] = useMutation(EditChildDocument)
  const formMethods = useForm<Values>({
    defaultValues: { name: kid.name, birthday: kid.birthday ?? "", allergies: kid.allergies ?? "", needsApproval: kid.needsApproval },
  })
  const { handleSubmit, setValue, control, formState: { isSubmitting } } = formMethods
  const needsApproval = useWatch({ control, name: "needsApproval" })
  const { close } = useModal()

  const submit = handleSubmit(({ name, birthday, allergies, needsApproval }) =>
    editChild({ variables: { id: kid.id, householdId, name: name.trim(), birthday: birthday || null, allergies, needsApproval } })
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch((error) => toast.error(errorText(error, "Couldn't save that"))))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <FormInput<Values> name="name" label="Name" errorMessage="Add their name" maxLength={100} required />
        <FormDate<Values> name="birthday" label="Birthday (optional)" allowPast max={toDateInput(new Date())} />
        <FormInput<Values> name="allergies" label="Allergies (optional)" placeholder="Peanuts, tree nuts" maxLength={500} />
        <Checkbox
          checked={needsApproval}
          onChange={(on) => setValue("needsApproval", on, { shouldDirty: true })}
          label={<Text style={styles.strong}>Check their tasks before they count</Text>}
          detail="Otherwise a task they tick off is marked done straight away."
        />
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  strong: { ...text.sm, fontWeight: "500", color: colors.ink },
}))

export default EditKidForm
