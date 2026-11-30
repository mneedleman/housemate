import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { toast } from "react-toastify"
import { RemoveUserFromHouseholdDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/Modal"

type Props = {
  householdId: string
  householdName: string
  member: { id: string, name?: string | null, email: string }
}

/** Owner only: takes a member out of the household. Their account and other households are untouched. */
const RemoveMemberForm = ({ householdId, householdName, member }: Props) => {
  const [remove, { loading }] = useMutation(RemoveUserFromHouseholdDocument, {
    variables: { id: householdId, userId: member.id },
    refetchQueries: ["households"],
  })
  const { close } = useModal()
  const who = member.name || member.email

  const onRemove = () =>
    remove()
      .then(() => {
        toast.success(`Removed ${who} from ${householdName}`)
        close()
      })
      .catch((error) =>
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't remove that member")
      )

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        <span className="font-medium text-ink">{who}</span> will lose access to {householdName}'s tasks and
        leftovers straight away. Anything they added stays. To come back, they'll need a new invitation.
      </p>
      <FormActions submitLabel="Remove" variant="danger" submitting={loading} onSubmit={onRemove} />
    </div>
  )
}

export default RemoveMemberForm
