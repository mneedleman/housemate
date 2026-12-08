import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { LockClosedIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { DeleteAccountDocument, HouseholdsDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { useAuth } from "./authContext"

// One "owner_<householdId>" select per household that needs a new owner, kept flat so each
// field's error shows under it
type FormValues = { password: string } & Record<`owner_${string}`, string>

/**
 * Deleting an account: households you own with others need a new owner (as when leaving),
 * households where you're the only member are deleted, and the password confirms it's you.
 */
const DeleteAccountForm = () => {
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

  const onSubmit: SubmitHandler<FormValues> = (values) =>
    deleteAccount({
      variables: {
        password: values.password,
        newOwners: toHandOver.map((h) => ({ householdId: h.id, userId: values[`owner_${h.id}`] })),
      },
    })
      .then(() => {
        logout("/login")
        toast.success("Your account has been deleted")
      })
      .catch((error) =>
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't delete your account")
      )

  if (loading && !data) return <p className="text-sm text-muted">Loading your households…</p>

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <p className="text-[15px] text-muted">
          This permanently deletes your account and signs you out everywhere. It can't be undone. Shared tasks
          and leftovers you added to households stay for the other members; your private tasks are deleted.
        </p>

        {toDelete.length > 0 && (
          <div className="rounded-xl bg-danger-soft p-3.5 text-sm text-danger">
            <p>You're the only member of these, so they'll be deleted with all of their tasks and leftovers:</p>
            <ul className="mt-1.5 list-disc pl-5 font-medium">
              {toDelete.map((h) => <li key={h.id}>{h.name}</li>)}
            </ul>
          </div>
        )}

        {toHandOver.map((h) => (
          <FormSelect<FormValues>
            key={h.id}
            label={`New owner of ${h.name}`}
            fieldName={`owner_${h.id}`}
            placeholder="Choose a member"
            errorMessage="Choose a new owner"
            options={h.others.map((member) => ({ value: member.id, label: member.name || member.email }))}
            required
          />
        ))}

        <FormInput<FormValues>
          label="Your password"
          fieldName="password"
          type="password"
          autoComplete="current-password"
          icon={<LockClosedIcon />}
          errorMessage="Enter your password to confirm"
          required
        />
        <FormActions submitLabel="Delete my account" variant="danger" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default DeleteAccountForm
