import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { useState } from "react"
import { toast } from "react-toastify"
import { RemoveUserFromHouseholdDocument, TimelineItemsDocument, type AssignedTasksEnum } from "src/__generated__/types"
import { cn } from "src/utils/cn"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"

type Props = {
  householdId: string
  householdName: string
  member: { id: string, name?: string | null, email: string }
}

const TASK_CHOICES: { value: AssignedTasksEnum, label: string }[] = [
  { value: "unassign", label: "Unassign them" },
  { value: "assign_to_owner", label: "Assign them to me" },
]

/** Owner only: takes a member out of the household. Their account and other households are untouched. */
const RemoveMemberForm = ({ householdId, householdName, member }: Props) => {
  // Their tasks here need somewhere to go, so the owner is asked first
  const { data, loading: loadingTasks } = useQuery(TimelineItemsDocument, {
    variables: { householdIds: [householdId] },
    fetchPolicy: "network-only",
  })
  const assignedCount = data?.timelineItems?.filter((item) => item.assignees.some((assignee) => assignee.id === member.id)).length ?? 0
  const [assignedTasks, setAssignedTasks] = useState<AssignedTasksEnum>("unassign")

  const [remove, { loading }] = useMutation(RemoveUserFromHouseholdDocument, {
    refetchQueries: ["households", "timelineItems"],
  })
  const { close } = useModal()
  const who = member.name || member.email

  const onRemove = () =>
    remove({ variables: { id: householdId, userId: member.id, assignedTasks } })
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
      {assignedCount > 0 && (
        <fieldset className="rounded-xl border border-warn/40 bg-warn-soft p-4">
          <legend className="sr-only">Their assigned tasks</legend>
          <p className="text-sm font-medium text-warn">
            {who} is assigned {assignedCount === 1 ? "1 task" : `${assignedCount} tasks`} here.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {TASK_CHOICES.map(({ value, label }) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 text-[15px]">
                <input
                  type="radio"
                  name="assignedTasks"
                  value={value}
                  checked={assignedTasks === value}
                  onChange={() => setAssignedTasks(value)}
                  className="h-4 w-4 accent-accent"
                />
                <span className={cn(assignedTasks === value ? "text-ink" : "text-muted")}>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {/* Wait for the task count so the choice is never skipped */}
      <FormActions submitLabel="Remove" variant="danger" submitting={loading || loadingTasks} onSubmit={onRemove} />
    </div>
  )
}

export default RemoveMemberForm
