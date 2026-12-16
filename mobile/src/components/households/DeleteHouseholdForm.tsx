import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { DeleteHouseholdDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

type Props = { id: string, name: string, memberCount: number }

type FormValues = { confirmation: string }

/** Deleting wipes every member's tasks and leftovers, so it asks for the name to be typed. */
const DeleteHouseholdForm = ({ id, name, memberCount }: Props) => {
  const styles = useStyles()
  const [deleteHousehold] = useMutation(DeleteHouseholdDocument, {
    variables: { id },
    // Members may be moved to another household, which changes everything household-scoped
    refetchQueries: ["households", "currentUser", "timelineItems", "leftovers"],
  })
  const { close } = useModal()
  const formMethods = useForm<FormValues>({ defaultValues: { confirmation: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(() =>
    deleteHousehold()
      .then(() => {
        toast.success(`Deleted ${name}`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't delete that household")))

  const others = memberCount - 1

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <Text style={styles.muted}>
          <Text style={styles.strong}>{name}</Text> and all of its tasks and leftovers will be
          deleted{others > 0 ? ` for you and ${others === 1 ? "1 other member" : `${others} other members`}` : ""}.
          {" "}This can&apos;t be undone.
        </Text>
        <Text style={styles.muted}>Accounts aren&apos;t deleted. Anyone using it as their current household moves to another of theirs.</Text>
        <FormInput<FormValues> name="confirmation" label={`Type “${name}” to confirm`} autoCapitalize="none" autoComplete="off"
          errorMessage="Type the household's name to confirm" required
          validate={(value) => String(value ?? "").trim() === name.trim() || "That doesn't match the household's name"} />
        <FormActions submitLabel="Delete household" variant="danger" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  muted: { ...text["15"], color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
}))

export default DeleteHouseholdForm
