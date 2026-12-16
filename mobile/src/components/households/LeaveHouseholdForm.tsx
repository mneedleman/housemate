import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { LeaveHouseholdDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import { useFieldStyles } from "../forms/fieldStyles"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

type Member = { id: string, name?: string | null, email: string }

type Props = {
  id: string
  name: string
  isOwner: boolean
  /** Your private tasks here, which leaving deletes */
  privateTaskCount: number
  /** Everyone in the household except the current user */
  otherMembers: Member[]
}

type FormValues = { newOwnerId: string, confirmation: string }

/**
 * Three cases: a member just leaves; the owner picks who takes over first; and the last member
 * leaving deletes the household, so (like deleting it) they type its name to confirm.
 */
const LeaveHouseholdForm = ({ id, name, isOwner, privateTaskCount, otherMembers }: Props) => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const [leaveHousehold] = useMutation(LeaveHouseholdDocument, {
    // Leaving can change the current household, which scopes everything else
    refetchQueries: ["households", "currentUser", "timelineItems", "leftovers"],
  })
  const { close } = useModal()
  const formMethods = useForm<FormValues>({ defaultValues: { newOwnerId: "", confirmation: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const lastMember = otherMembers.length === 0
  const choosingOwner = isOwner && !lastMember

  const submit = handleSubmit(({ newOwnerId }) =>
    leaveHousehold({ variables: { id, newOwnerId: choosingOwner ? newOwnerId : null } })
      .then(() => {
        toast.success(lastMember ? `Left and deleted ${name}` : `Left ${name}`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't leave that household")))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        {lastMember ? (
          <>
            <Text style={styles.danger}>
              You&apos;re the only member, so leaving will <Text style={styles.bold}>delete {name}</Text> and all of its
              tasks and leftovers. This can&apos;t be undone.
            </Text>
            <FormInput<FormValues> name="confirmation" label={`Type “${name}” to confirm`} autoCapitalize="none" autoComplete="off"
              errorMessage="Type the household's name to confirm" required
              validate={(value) => String(value ?? "").trim() === name.trim() || "That doesn't match the household's name"} />
          </>
        ) : (
          <>
            <Text style={styles.muted}>
              You&apos;ll stop seeing <Text style={styles.strong}>{name}</Text>&apos;s tasks and leftovers. Shared tasks and
              leftovers you added stay for the other members. To come back, someone will need to invite you again.
            </Text>
            {privateTaskCount > 0 && (
              <Text style={styles.danger}>
                Your {privateTaskCount === 1 ? "private task" : `${privateTaskCount} private tasks`} here will
                be <Text style={styles.bold}>deleted</Text>. This can&apos;t be undone.
              </Text>
            )}
          </>
        )}
        {choosingOwner && (
          <View>
            <Text style={fieldStyles.description}>
              You own this household, so choose who takes over. They&apos;ll be able to invite and remove members, rename it and delete it.
            </Text>
            <FormSelect<FormValues> name="newOwnerId" label="New owner" placeholder="Choose a member" errorMessage="Choose a new owner"
              options={otherMembers.map((member) => ({ value: member.id, label: member.name || member.email }))} required />
          </View>
        )}
        <FormActions submitLabel={lastMember ? "Leave and delete" : "Leave household"} variant="danger"
          submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  muted: { ...text["15"], color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
  danger: { ...text.sm, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 14, overflow: "hidden" },
  bold: { fontWeight: "600" },
}))

export default LeaveHouseholdForm
