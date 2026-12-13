import { useApolloClient, useMutation } from "@apollo/client/react"
import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { SnoozeTimelineItemDocument, type TimelineItemFragment, UndoSnoozeTimelineItemDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/authContext"
import { fieldClass, labelClass } from "src/components/forms/fieldStyles"
import { useModal } from "src/components/modal/modalContext"
import Button from "src/components/ui/Button"
import { cn } from "src/utils/cn"
import { daysFromToday, fromDateInput, relativeDay, shortDate, startOfDay, toDate, toDateInput } from "src/utils/dateUtils"
import { firstName, listNames } from "src/utils/stringUtils"
import { toastSuggestion } from "src/utils/toastSuggestion"
import { toastWithUndo } from "src/utils/toastWithUndo"

type Props = Pick<TimelineItemFragment, "id" | "title" | "nextDueAt" | "assignees">

const PRESETS = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "Next week", days: 7 },
]

/** The start of the local day `days` from today. */
const daysAhead = (days: number) => {
  const date = startOfDay(new Date())
  date.setDate(date.getDate() + days)
  return date
}

/**
 * Puts a task off to a later day without marking it done. Snoozing never brings a task forward,
 * so only days after it's due (and after today) are offered; the server checks the same.
 */
const SnoozeItemForm = ({ id, title, nextDueAt, assignees }: Props) => {
  const { close } = useModal()
  const { currentUser } = useAuth()
  const apollo = useApolloClient()
  const [snooze, { loading }] = useMutation(SnoozeTimelineItemDocument)

  const due = toDate(nextDueAt)
  // The first day it can be put off to: tomorrow, or the day after it's due if that's later
  const earliestDays = Math.max(1, (due ? daysFromToday(due) : 0) + 1)
  const [customDate, setCustomDate] = useState(toDateInput(daysAhead(earliestDays)) ?? "")

  // Anyone in the household can snooze it, but it's someone else's to do
  const someoneElses = assignees.length > 0 && !assignees.some((member) => member.id === currentUser?.id)
  const assigneeNames = listNames(assignees.map((member) => firstName(member.name) || member.email))

  const snoozeTo = (date: Date) => {
    if (!nextDueAt) return
    const before = nextDueAt
    snooze({ variables: { id, snoozedUntil: date.toISOString() } })
      .then((result) => {
        close()
        const snoozedUntil = result.data?.snoozeTimelineItem.nextDueAt
        const message = `Snoozed “${title}” until ${shortDate(date)}`
        // Snoozed several times in a row, a change may be offered on the spot
        toastSuggestion(result.data?.snoozeTimelineItem.suggestion)
        if (!snoozedUntil) return toast.success(message)
        // The response updates the item in the cache, wherever it's listed
        toastWithUndo(message, () => apollo.mutate({
          mutation: UndoSnoozeTimelineItemDocument,
          variables: { id, snoozedUntil, nextDueAt: before },
        }), {
          undone: `“${title}” is back to its old due date`,
          failed: "Couldn't undo that",
        })
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't snooze that task"))
  }

  const submitCustom = () => {
    const iso = fromDateInput(customDate)
    if (iso) snoozeTo(new Date(iso))
  }

  const overdue = !!due && daysFromToday(due) < 0

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[15px] font-medium text-ink">{title}</p>
        {due && (
          <p className={cn("mt-0.5 text-sm", overdue ? "text-danger" : "text-muted")}>
            {overdue ? "Was due" : "Due"} {shortDate(due)} <span className="opacity-70">· {relativeDay(due)}</span>
          </p>
        )}
      </div>

      {someoneElses && (
        <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-3 text-sm text-warn">
          <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>This is assigned to {assigneeNames}. Snoozing it moves the due date for them too.</span>
        </p>
      )}

      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map(({ label, days }) => (
          <Button
            key={days}
            variant="secondary"
            className="h-auto flex-col gap-0.5 py-2"
            disabled={loading || days < earliestDays}
            onClick={() => snoozeTo(daysAhead(days))}
          >
            <span>{label}</span>
            <span className="text-xs font-normal text-muted">{shortDate(daysAhead(days))}</span>
          </Button>
        ))}
      </div>

      <div>
        <label htmlFor={`snooze-${id}`} className={labelClass}>Or pick a day</label>
        <div className="flex gap-2">
          <input
            id={`snooze-${id}`}
            type="date"
            className={fieldClass}
            min={toDateInput(daysAhead(earliestDays))}
            value={customDate}
            onChange={(event) => setCustomDate(event.target.value)}
          />
          <Button loading={loading} disabled={!customDate} onClick={submitCustom}>Snooze</Button>
        </div>
      </div>
    </div>
  )
}

export default SnoozeItemForm
