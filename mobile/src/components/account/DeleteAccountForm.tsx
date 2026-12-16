import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { DeleteAccountDocument, HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { toast } from "../toast/toast"

// One "owner_<householdId>" field per household that needs a new owner
type FormValues = { password: string } & Record<`owner_${string}`, string>

/**
 * Deleting an account, as on the web: households you own with others need a new owner,
 * households where you're the only member are deleted, and the password confirms it's you.
 */
const DeleteAccountForm = () => {
  const styles = useStyles()
  const { currentUser, logout } = useAuth()
  const { data, loading } = useQuery(HouseholdsDocument)
  const [deleteAccount] = useMutation(DeleteAccountDocument)
  const formMethods = useForm<FormValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const households = (data?.households ?? []).map((household) => ({
    ...household,
    others: (household.users ?? []).filter((member) => member.id !== currentUser?.id),
  }))
  const toHandOver = households.filter((h) => h.isOwner && h.others.length > 0)
  const toDelete = households.filter((h) => h.others.length === 0)

  const submit = handleSubmit((values) =>
    deleteAccount({
      variables: {
        password: values.password,
        newOwners: toHandOver.map((h) => ({ householdId: h.id, userId: values[`owner_${h.id}`] })),
      },
    })
      .then(() => logout())
      .then(() => toast.success("Your account has been deleted"))
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't delete your account")))

  if (loading && !data) return <Text style={styles.muted}>Loading your households…</Text>

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <Text style={styles.intro}>
          This permanently deletes your account and signs you out everywhere. It can&apos;t be undone. Shared tasks
          and leftovers you added to households stay for the other members; your private tasks are deleted.
        </Text>

        {toDelete.length > 0 && (
          <View style={styles.warning}>
            <Text style={styles.warningText}>
              You&apos;re the only member of these, so they&apos;ll be deleted with all of their tasks and leftovers:
            </Text>
            {toDelete.map((h) => <Text key={h.id} style={[styles.warningText, styles.strong]}>•  {h.name}</Text>)}
          </View>
        )}

        {toHandOver.map((h) => (
          <FormSelect<FormValues>
            key={h.id}
            name={`owner_${h.id}`}
            label={`New owner of ${h.name}`}
            placeholder="Choose a member"
            errorMessage="Choose a new owner"
            options={h.others.map((member) => ({ value: member.id, label: member.name || member.email }))}
            required
          />
        ))}

        <FormInput<FormValues> name="password" label="Your password" icon="LockClosed" secureTextEntry
          autoComplete="current-password" textContentType="password" errorMessage="Enter your password to confirm" required />
        <FormActions submitLabel="Delete my account" variant="danger" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  intro: { ...text["15"], color: colors.muted },
  warning: { borderRadius: 12, backgroundColor: colors.dangerSoft, padding: 14, gap: 4 },
  warningText: { ...text.sm, color: colors.danger },
  strong: { fontWeight: "500" },
  muted: { ...text.sm, color: colors.muted },
}))

export default DeleteAccountForm
