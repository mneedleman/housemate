import { useApolloClient, useMutation } from "@apollo/client/react"
import { useRef, useState } from "react"
import { BellIcon, CheckIcon, ChevronDownIcon, ClockIcon, PauseIcon, GroupIcon, HandIcon, HomeIcon, LockClosedIcon, LoopIcon, Pencil1Icon, PersonIcon, ResetIcon, StarIcon, TargetIcon, TimerIcon, TrackNextIcon, TrashIcon, UpdateIcon } from '@radix-ui/react-icons'
import { toast } from 'react-toastify'
import { CompleteTimelineItemDocument, ReviewTaskSubmissionDocument, SetTimelineItemRemindersMutedDocument, SkipTimelineItemDocument, TickChecklistStepDocument, type TimelineItemFragment, UndoCompleteTimelineItemDocument, UndoSkipTimelineItemDocument } from 'src/__generated__/types'
import { cn } from 'src/utils/cn'
import { relativeDay, shortDate, toDate } from 'src/utils/dateUtils'
import useIsTruncated from '../../hooks/useIsTruncated'
import useToggle from '../../hooks/useToggle'
import { useAuth } from '../auth/authContext'
import DropMenu, { type Option } from '../dropdown/DropMenu'
import Modal from '../modal/Modal'
import Badge, { type Tone } from '../ui/Badge'
import Card from '../ui/Card'
import CheckButton from '../ui/CheckButton'
import { firstName, listNames } from 'src/utils/stringUtils'
import { toastSuggestion } from 'src/utils/toastSuggestion'
import { toastWithUndo } from 'src/utils/toastWithUndo'
import { dayOf, useAwayToday } from '../pauses/pauseUtils'
import SendBackForm from '../kids/SendBackForm'
import { pointsLabel } from '../kids/kidUtils'
import DeleteItemForm from './forms/DeleteItemForm'
import ItemHistory from './ItemHistory'
import EditItemForm from './forms/EditItemForm'
import SnoozeItemForm from './forms/SnoozeItemForm'
import { dueLabel, statusIntensity, statusOf, statusShade, type TimelineStatus } from './timelineUtils'

export type ItemProps = TimelineItemFragment & {
  /** Label the card with its household (when the timeline shows several) */
  showHousehold?: boolean
}

const statusTone: Record<TimelineStatus, Tone> = {
  overdue: "danger",
  today: "warn",
  soon: "warn",
  later: "accent",
  unscheduled: "neutral",
}

const statusBar: Record<TimelineStatus, string> = {
  overdue: "bg-status-overdue",
  today: "bg-status-soon",
  soon: "bg-status-soon",
  later: "bg-status-later",
  unscheduled: "bg-line",
}

// Long enough to see the tick land
const DONE_DELAY_MS = 600

const Item = ({ showHousehold, ...item }: ItemProps) => {
  const { id, title, body, lastCompletedAt } = item
  const [showDetails, toggleShowDetails] = useToggle()
  const [trashOpen, toggleTrash, setTrashOpen] = useToggle()
  const [editOpen, toggleEdit, setEditOpen] = useToggle()
  const [snoozeOpen, toggleSnooze, setSnoozeOpen] = useToggle()
  const [sendBackOpen, toggleSendBack, setSendBackOpen] = useToggle()

  const status = statusOf(item)
  const frequency = item.repeatLabel
  const lastDone = toDate(lastCompletedAt)
  const steps = item.checklist
  const hasDetails = !!body || !!lastDone || steps.length > 0
  // A title too long for one line ends in "…"; opening the item shows all of it, wrapped. Open,
  // it isn't cut off anymore, so it stays openable (to close it) while it's open.
  const titleRef = useRef<HTMLSpanElement>(null)
  const titleCutOff = useIsTruncated(titleRef, title)
  const canOpen = hasDetails || titleCutOff || showDetails

  // With dynamic colors on, the bar keeps its status color but shifts shade as the item
  // moves through that status (see statusShade)
  const { currentUser } = useAuth()
  const intensity = currentUser?.dynamicItemColors ? statusIntensity(item) : null
  const barColor = intensity === null ? undefined : statusShade(status, intensity)

  // First names keep the badge short: "You", "Alex", "You and Alex", "Alex +2"
  const { assignees } = item
  const away = useAwayToday()
  const nameOf = (member: (typeof assignees)[number]) =>
    (member.id === currentUser?.id ? "You" : firstName(member.name) || member.email) + (away.has(member.id) ? " (away)" : "")
  const assignedToMe = assignees.some((member) => member.id === currentUser?.id)
  // You first, then everyone else in order
  const names = [...assignees].sort((a, b) => Number(b.id === currentUser?.id) - Number(a.id === currentUser?.id)).map(nameOf)
  const assigneeLabel = names.length === 0 ? null
    : names.length <= 2 ? listNames(names)
    : `${names[0]} +${names.length - 1}`

  // Any household member can do this; the server records the time
  // The tick stays filled while the request runs, plus a beat so it registers; the item
  // itself stays listed (with its next due date), so the tick then clears for next time. A
  // one-off is done for good, so it then leaves the list (and undoing brings it back).
  const [complete] = useMutation(CompleteTimelineItemDocument)
  const apollo = useApolloClient()
  const [completing, setCompleting] = useState(false)
  const markDone = () => {
    if (completing) return
    // A kid says they've done it: ticking it approves that, so it's theirs (with its points)
    if (waiting) return review(true)
    setCompleting(true)
    // Undo puts these back; the server keeps no history of its own
    const before = { lastCompletedAt: item.lastCompletedAt ?? null, nextDueAt: item.nextDueAt ?? null }
    Promise.all([complete({ variables: { id, nextDueAt: before.nextDueAt } }), new Promise((resolve) => setTimeout(resolve, DONE_DELAY_MS))])
      .then(([result]) => {
        const completedAt = result.data?.completeTimelineItem?.lastCompletedAt
        // Taking turns, it's passed on to whoever's next
        const nextUp = item.rotation && result.data?.completeTimelineItem?.assignees[0]
        const done = !!result.data?.completeTimelineItem?.done
        // The response updates the item in the cache, but only a refetch takes it off the list
        if (done) apollo.refetchQueries({ include: ["timelineItems"] })
        const message = `Marked “${title}” done` + (done ? ". It's off your timeline." : "") + (nextUp
          ? `. ${nextUp.id === currentUser?.id ? "Your" : `${firstName(nextUp.name) || nextUp.email}'s`} turn next.`
          : "")
        if (!completedAt) return toast.success(message)
        // The response updates the item in the cache, wherever it's listed
        const undo = () => apollo.mutate({
          mutation: UndoCompleteTimelineItemDocument,
          variables: { id, completedAt, ...before },
          // Back on the list it left
          refetchQueries: done ? ["timelineItems"] : undefined,
        })
        toastWithUndo(message, undo, {
          undone: `“${title}” isn't marked done anymore`,
          failed: "Couldn't undo that",
        })
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't update that task"))
      .finally(() => setCompleting(false))
  }

  // Passes over this time without doing it: it's due the time after instead (the server moves an
  // overdue one on until that's in the future), and the skip is recorded. Not marked done, so
  // nobody's turn passes. Only a repeating task with a due date has a next time to skip to.
  const canSkip = !item.oneOff && !!item.nextDueAt
  const skip = () => {
    const before = item.nextDueAt
    if (!before) return
    apollo.mutate({ mutation: SkipTimelineItemDocument, variables: { id, nextDueAt: before } })
      .then((result) => {
        const skippedUntil = result.data?.skipTimelineItem.nextDueAt
        const next = toDate(skippedUntil)
        const message = `Skipped “${title}” this time` + (next ? `. Next due ${shortDate(next)}.` : "")
        // Skipped several times in a row, a change may be offered on the spot
        toastSuggestion(result.data?.skipTimelineItem.suggestion)
        if (!skippedUntil) return toast.success(message)
        // The response updates the item in the cache, wherever it's listed
        toastWithUndo(message, () => apollo.mutate({
          mutation: UndoSkipTimelineItemDocument,
          variables: { id, skippedUntil, nextDueAt: before },
        }), {
          undone: `“${title}” is back to its old due date`,
          failed: "Couldn't undo that",
        })
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't skip that task"))
  }

  // Only theirs: no reminders or overdue notices about it go out to them; others still hear.
  // Offered where reminders would reach them (a repeating task that's theirs or nobody's), and
  // always once it's muted, so it can be turned back on.
  const canMute = item.remindersMuted || (!item.oneOff && (assignees.length === 0 || assignedToMe))
  const setMuted = (muted: boolean) => {
    // The response updates remindersMuted in the cache
    apollo.mutate({ mutation: SetTimelineItemRemindersMutedDocument, variables: { id, muted } })
      .then(() => toastWithUndo(
        muted ? `You won't get reminders about “${title}”` : `Reminders about “${title}” are back on`,
        () => apollo.mutate({ mutation: SetTimelineItemRemindersMutedDocument, variables: { id, muted: !muted } }),
        { undone: muted ? "Reminders are back on" : "Reminders are off again", failed: "Couldn't undo that" },
      ))
      .catch(() => toast.error("Couldn't change reminders for that task"))
  }

  // A kid says they've done it: a grown-up approves it (it's marked done by them) or sends it back
  const waiting = item.submission?.status === "pending" ? item.submission : null
  const review = (approve: boolean) => {
    if (!waiting) return
    apollo.mutate({
      mutation: ReviewTaskSubmissionDocument,
      variables: { id: waiting.id, approve },
      refetchQueries: ["taskSubmissions", "households", "childTasks", "child"],
    })
      .then(() => toast.success(`“${title}” is done. Nice work, ${firstName(waiting.child.name)}!`))
      .catch((error: Error) => toast.error(error.message || "Couldn't approve that"))
  }

  // Steps can be ticked from here too, as well as on the kid's own screen
  const tickStep = (index: number, done: boolean) =>
    apollo.mutate({ mutation: TickChecklistStepDocument, variables: { id, index, done } })
      .catch(() => toast.error("Couldn't tick that off"))

  const options: Option[] = [
    ...(waiting ? [
      { label: `Approve ${firstName(waiting.child.name)}'s “done”`, icon: <CheckIcon />, onSelect: () => review(true) },
      { label: "Send it back", icon: <ResetIcon />, onSelect: toggleSendBack },
    ] : [{ label: "Mark done", icon: <CheckIcon />, onSelect: markDone }]),
    // Only a task with a due date has one to put off
    ...(item.nextDueAt ? [{ label: "Snooze", icon: <TimerIcon />, onSelect: toggleSnooze }] : []),
    ...(canSkip ? [{ label: "Skip this time", icon: <TrackNextIcon />, onSelect: skip }] : []),
    ...(canMute ? [{
      label: item.remindersMuted ? "Remind me about this again" : "Don't remind me about this",
      icon: <BellIcon />,
      onSelect: () => setMuted(!item.remindersMuted),
    }] : []),
    { label: "Edit", icon: <Pencil1Icon />, onSelect: toggleEdit },
    { label: "Delete", icon: <TrashIcon />, onSelect: toggleTrash, tone: "danger" }
  ]

  return (
    <Card className={cn("relative overflow-visible", item.pausedUntil && "opacity-60")}>
      <span
        className={cn("absolute inset-y-3 left-0 w-1 rounded-r-full", !barColor && statusBar[status])}
        style={barColor ? { backgroundColor: barColor } : undefined}
        aria-hidden
      />
      <div className="flex items-center gap-2 py-3.5 pr-2 pl-5">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={toggleShowDetails}
          aria-expanded={showDetails}
          disabled={!canOpen}
          title={titleCutOff && !showDetails ? title : undefined}
        >
          <span className={cn("flex gap-1.5", showDetails ? "items-start" : "items-center")}>
            {/* min-w-0 lets it shrink below its text's width, so the "…" shows instead of it overflowing */}
            <span
              ref={titleRef}
              className={cn(
                "min-w-0 text-[15px] font-medium",
                // Open, it wraps, breaking even a long unbroken word rather than overflowing
                showDetails ? "wrap-anywhere" : "truncate",
              )}
            >
              {title}
            </span>
            {canOpen && (
              <ChevronDownIcon
                className={cn("h-4 w-4 shrink-0 text-muted transition-transform", showDetails && "mt-0.75 rotate-180")}
              />
            )}
          </span>
          <span className="mt-2 flex flex-wrap gap-1.5">
            {item.pausedUntil
              ? <Badge icon={<PauseIcon className="h-3 w-3" />}>Paused until {shortDate(dayOf(item.pausedUntil))}</Badge>
              : <Badge tone={statusTone[status]} icon={<ClockIcon className="h-3 w-3" />}>{dueLabel(item)}</Badge>}
            {frequency && (
              <Badge icon={item.oneOff ? <TargetIcon className="h-3 w-3" /> : <LoopIcon className="h-3 w-3" />}>{frequency}</Badge>
            )}
            {/* Only ever yours, so it says that instead of who it's assigned to */}
            {item.private && <Badge icon={<LockClosedIcon className="h-3 w-3" />}>Private</Badge>}
            {assigneeLabel && (
              <Badge
                tone={assignedToMe ? "accent" : "neutral"}
                icon={item.rotation ? <UpdateIcon className="h-3 w-3" /> : assignees.length > 1 ? <GroupIcon className="h-3 w-3" /> : <PersonIcon className="h-3 w-3" />}
                title={item.rotation
                  ? `Takes turns: ${item.rotation.map((member) => firstName(member.name) || member.email).join(" → ")}`
                  : names.length > 2 ? `Assigned to ${listNames(names)}` : undefined}
              >
                {assigneeLabel}
              </Badge>
            )}
            {waiting && (
              <Badge tone="ok" icon={<HandIcon className="h-3 w-3" />}>{firstName(waiting.child.name)} says it's done</Badge>
            )}
            {!waiting && steps.length > 0 && item.checklistDone.length > 0 && (
              <Badge>{item.checklistDone.length} of {steps.length} steps</Badge>
            )}
            {!!item.points && <Badge icon={<StarIcon className="h-3 w-3" />} title={`Earns ${pointsLabel(item.points)}`}>{item.points}</Badge>}
            {showHousehold && <Badge icon={<HomeIcon className="h-3 w-3" />}>{item.household.name}</Badge>}
          </span>
        </button>
        <div className="flex shrink-0 items-center self-center">
          <CheckButton
            checked={completing}
            onClick={markDone}
            label={waiting ? `Approve ${firstName(waiting.child.name)}'s “done” for ${title}` : `Mark ${title} done`}
            title={waiting ? `Approve ${firstName(waiting.child.name)}'s “done”` : "Done"}
          />
          <DropMenu options={options} label={`Options for ${title}`} />
        </div>
      </div>

      {/* Opened only to see the whole title, there's nothing more to show below */}
      {showDetails && hasDetails && (
        <div className="animate-fade-in space-y-2 border-t border-line px-5 py-3 text-sm">
          {body && <p className="whitespace-pre-line text-ink/90">{body}</p>}
          {steps.length > 0 && (
            <ul className="space-y-1">
              {steps.map((step, index) => {
                const ticked = item.checklistDone.includes(index)
                return (
                  <li key={index}>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ticked}
                        onChange={() => tickStep(index, !ticked)}
                        className="h-4 w-4 accent-ok"
                      />
                      <span className={cn(ticked && "text-muted line-through")}>{step}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          {lastDone && (
            <p className="text-muted">
              Last done {shortDate(lastDone)} <span className="text-muted/70">· {relativeDay(lastDone)}</span>
            </p>
          )}
          {lastDone && <ItemHistory id={id} />}
        </div>
      )}

      <Modal open={trashOpen} onClose={() => setTrashOpen(false)} title="Delete task?">
        <DeleteItemForm id={id} title={title} />
      </Modal>
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit task">
        <EditItemForm id={id} />
      </Modal>
      <Modal open={sendBackOpen} onClose={() => setSendBackOpen(false)} title="Send it back?">
        {waiting && <SendBackForm submissionId={waiting.id} kidName={waiting.child.name ?? "them"} title={title} />}
      </Modal>
      <Modal open={snoozeOpen} onClose={() => setSnoozeOpen(false)} title="Snooze task">
        <SnoozeItemForm id={id} title={title} nextDueAt={item.nextDueAt} assignees={assignees} />
      </Modal>
    </Card>
  )
}

export default Item
