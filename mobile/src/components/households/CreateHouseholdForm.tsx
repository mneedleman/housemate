import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useController, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { CreateHouseholdDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Button from "../ui/Button"
import Checkbox from "../ui/Checkbox"

type FormValues = { name: string, makeCurrent: boolean }

const CreateHouseholdForm = () => {
  const [createHousehold] = useMutation(CreateHouseholdDocument)
  const { currentUser } = useAuth()
  const { close } = useModal()
  const styles = useStyles()
  // Someone without a current household can't add tasks or leftovers yet, so default to switching
  const formMethods = useForm<FormValues>({ defaultValues: { name: "", makeCurrent: !currentUser?.householdId } })
  const { handleSubmit, control, formState: { isSubmitting } } = formMethods
  const { field: makeCurrentField } = useController({ control, name: "makeCurrent" })

  const submit = handleSubmit(({ name, makeCurrent }) =>
    createHousehold({
      variables: { name, makeCurrent },
      // Switching changes whose tasks and leftovers you see, and moves the "Current" badge;
      // currentUser for its household limit, too
      refetchQueries: makeCurrent ? ["households", "currentUser", "timelineItems", "leftovers"] : ["households", "currentUser"],
    }).then(() => {
      toast.success(makeCurrent ? `Switched to ${name.trim()}` : `${name.trim()} created`)
      close()
    }).catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't create that household")))

  // The free plan's one household is taken (households on Plus don't count): the API would refuse
  const limit = currentUser?.householdLimit
  if (limit?.max != null && limit.used >= limit.max) {
    return (
      <View style={{ gap: 16 }}>
        <Text style={styles.notice}>
          The free plan includes one household, and you&apos;re already in {limit.used === 1 ? "one" : limit.used}. To start
          another, leave your other household or upgrade to Plus.
        </Text>
        <Button variant="secondary" onPress={close}>Close</Button>
      </View>
    )
  }

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<FormValues> name="name" label="Name" placeholder="The Beach House" maxLength={100} errorMessage="Give it a name"
          validate={(value) => String(value ?? "").trim().length > 0 || "Give it a name"} required />
        <Checkbox
          checked={makeCurrentField.value}
          onChange={makeCurrentField.onChange}
          label="Switch to this household"
          detail="Your timeline and leftovers will show this household's items."
        />
        <FormActions submitLabel="Create household" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  notice: { ...text.sm, color: colors.warn, backgroundColor: colors.warnSoft, borderRadius: 12, padding: 14, overflow: "hidden" },
}))

export default CreateHouseholdForm
