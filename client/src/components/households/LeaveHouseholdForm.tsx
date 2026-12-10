import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { LeaveHouseholdDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import FormSelect from "../forms/FormSelect"
import { useModal } from "../modal/modalContext"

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
  const [leaveHousehold] = useMutation(LeaveHouseholdDocument, {
    // Leaving can change the current household, which scopes everything else
    refetchQueries: ["households", "currentUser", "timelineItems", "leftovers"],
  })
  const { close } = useModal()
  const formMethods = useForm<FormValues>({ defaultValues: { newOwnerId: "", confirmation: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const lastMember = otherMembers.length === 0
  const choosingOwner = isOwner && !lastMember

  const onSubmit: SubmitHandler<FormValues> = ({ newOwnerId }) =>
    leaveHousehold({ variables: { id, newOwnerId: choosingOwner ? newOwnerId : null } })
      .then(() => {
        toast.success(lastMember ? `Left and deleted ${name}` : `Left ${name}`)
        close()
      })
      .catch((error) =>
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't leave that household")
      )

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {lastMember ? (
          <>
            <p className="rounded-xl bg-danger-soft p-3.5 text-sm text-danger">
              You're the only member, so leaving will <span className="font-semibold">delete {name}</span> and
              all of its tasks and leftovers. This can't be undone.
            </p>
            <FormInput
              label={`Type “${name}” to confirm`}
              fieldName="confirmation"
              autoComplete="off"
              errorMessage="Type the household's name to confirm"
              validate={(value) => String(value ?? "").trim() === name.trim() || "That doesn't match the household's name"}
              required
            />
          </>
        ) : (
          <>
            <p className="text-[15px] text-muted">
              You'll stop seeing <span className="font-medium text-ink">{name}</span>'s tasks and leftovers. Shared
              tasks and leftovers you added stay for the other members. To come back, someone will need to invite
              you again.
            </p>
            {privateTaskCount > 0 && (
              <p className="rounded-xl bg-danger-soft p-3.5 text-sm text-danger">
                Your {privateTaskCount === 1 ? "private task" : `${privateTaskCount} private tasks`} here will
                be <span className="font-semibold">deleted</span>. This can't be undone.
              </p>
            )}
          </>
        )}
        {choosingOwner && (
          <FormSelect<FormValues>
            label="New owner"
            description="You own this household, so choose who takes over. They'll be able to invite and remove members, rename it and delete it."
            fieldName="newOwnerId"
            placeholder="Choose a member"
            errorMessage="Choose a new owner"
            options={otherMembers.map((member) => ({ value: member.id, label: member.name || member.email }))}
            required
          />
        )}
        <FormActions
          submitLabel={lastMember ? "Leave and delete" : "Leave household"}
          variant="danger"
          submitting={isSubmitting}
        />
      </form>
    </FormProvider>
  )
}

export default LeaveHouseholdForm
