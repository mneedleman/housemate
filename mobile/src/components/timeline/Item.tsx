import { useApolloClient, useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import {
  CompleteTimelineItemDocument, ReviewTaskSubmissionDocument, SetTimelineItemRemindersMutedDocument, SkipTimelineItemDocument,
  TickChecklistStepDocument, type TimelineItemFragment, UndoCompleteTimelineItemDocument, UndoSkipTimelineItemDocument,
} from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { relativeDay, shortDate, toDate } from "@/utils/dateUtils"
import { firstName, listNames } from "@/utils/stringUtils"
import { errorText, pointsLabel } from "../kids/kidUtils"
import SendBackForm from "../kids/SendBackForm"
import Modal from "../modal/Modal"
import { dayOf, useAwayToday } from "../pauses/pauseUtils"
import MenuSheet, { type Option } from "../sheet/MenuSheet"
import { toastSuggestion } from "../suggestions/toastSuggestion"
import { toast } from "../toast/toast"
import Badge, { type Tone } from "../ui/Badge"
import { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import CheckButton from "../ui/CheckButton"
import Checkbox from "../ui/Checkbox"
import Icon from "../ui/Icon"
import DeleteItemForm from "./forms/DeleteItemForm"
import EditItemForm from "./forms/EditItemForm"
import SnoozeItemForm from "./forms/SnoozeItemForm"
import ItemHistory from "./ItemHistory"
import { dueLabel, statusIntensity, statusOf, statusShade, type TimelineStatus } from "./timelineUtils"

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

// Long enough to see the tick land
const DONE_DELAY_MS = 600

/** A task card, as on the web's timeline: status bar, badges, a tick to mark it done, and "…" */
const Item = ({ showHousehold, ...item }: ItemProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { id, title, body, lastCompletedAt } = item
  const [showDetails, setShowDetails] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [titleCutOff, setTitleCutOff] = useState(false)
  const [trashOpen, setTrashOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [snoozeOpen, setSnoozeOpen] = useState(false)
  const [sendBackOpen, setSendBackOpen] = useState(false)

  const status = statusOf(item)
  const lastDone = toDate(lastCompletedAt)
  const steps = item.checklist
  const hasDetails = !!body || !!lastDone || steps.length > 0
  // A title too long for one line ends in "…"; opening the item shows all of it
  const canOpen = hasDetails || titleCutOff || showDetails

  // With dynamic colors on, the bar keeps its status color but shifts shade as the item
  // moves through that status (see statusShade)
  const { currentUser } = useAuth()
  const intensity = currentUser?.dynamicItemColors ? statusIntensity(item) : null
  const statusBar: Record<TimelineStatus, string> = {
    overdue: colors.statusOverdue,
    today: colors.statusSoon,
    soon: colors.statusSoon,
    later: colors.statusLater,
    unscheduled: colors.line,
  }
  const barColor = (intensity === null ? undefined : statusShade(status, intensity, colors)) ?? statusBar[status]

  // First names keep the badge short: "You", "Alex", "You and Alex", "Alex +2"
  const { assignees } = item
  const away = useAwayToday()
  const nameOf = (member: (typeof assignees)[number]) =>
    (member.id === currentUser?.id ? "You" : firstName(member.name) || member.email) + (away.has(member.id) ? " (away)" : "")
  const assignedToMe = assignees.some((member) => member.id === currentUser?.id)
  const names = [...assignees].sort((a, b) => Number(b.id === currentUser?.id) - Number(a.id === currentUser?.id)).map(nameOf)
  const assigneeLabel = names.length === 0 ? null
    : names.length <= 2 ? listNames(names)
    : `${names[0]} +${names.length - 1}`

  // Any household member can do this; the server records the time. The tick stays filled while
  // the request runs, plus a beat so it registers. A one-off is done for good, so it leaves the list.
  const [complete] = useMutation(CompleteTimelineItemDocument)
  const apollo = useApolloClient()
  const [completing, setCompleting] = useState(false)
  const markDone = () => {
    if (completing) return
    // A kid says they've done it: ticking it approves that, so it's theirs (with its points)
    if (waiting) return review()
    setCompleting(true)
    const before = { lastCompletedAt: item.lastCompletedAt ?? null, nextDueAt: item.nextDueAt ?? null }
    Promise.all([complete({ variables: { id, nextDueAt: before.nextDueAt } }), new Promise((resolve) => setTimeout(resolve, DONE_DELAY_MS))])
      .then(([result]) => {
        const completedAt = result.data?.completeTimelineItem?.lastCompletedAt
        const nextUp = item.rotation && result.data?.completeTimelineItem?.assignees[0]
        const done = !!result.data?.completeTimelineItem?.done
        if (done) apollo.refetchQueries({ include: ["timelineItems"] })
        const message = `Marked “${title}” done` + (done ? ". It's off your timeline." : "") + (nextUp
          ? `. ${nextUp.id === currentUser?.id ? "Your" : `${firstName(nextUp.name) || nextUp.email}'s`} turn next.`
          : "")
        if (!completedAt) return toast.success(message)
        toast.withUndo(message, () => apollo.mutate({
          mutation: UndoCompleteTimelineItemDocument,
          variables: { id, completedAt, ...before },
          refetchQueries: done ? ["timelineItems"] : undefined,
        }), {
          undone: `“${title}” isn't marked done anymore`,
          failed: "Couldn't undo that",
        })
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't update that task"))
      .finally(() => setCompleting(false))
  }

  // Passes over this time without doing it: due the time after instead. Only a repeating task
  // with a due date has a next time to skip to.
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
        toast.withUndo(message, () => apollo.mutate({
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
      .then(() => toast.withUndo(
        muted ? `You won't get reminders about “${title}”` : `Reminders about “${title}” are back on`,
        () => apollo.mutate({ mutation: SetTimelineItemRemindersMutedDocument, variables: { id, muted: !muted } }),
        { undone: muted ? "Reminders are back on" : "Reminders are off again", failed: "Couldn't undo that" },
      ))
      .catch(() => toast.error("Couldn't change reminders for that task"))
  }

  // A kid says they've done it: a grown-up approves it (it's marked done by them) or sends it back
  const waiting = item.submission?.status === "pending" ? item.submission : null
  const kid = waiting ? firstName(waiting.child.name) ?? "them" : null
  const review = () => {
    if (!waiting) return
    setCompleting(true)
    apollo.mutate({
      mutation: ReviewTaskSubmissionDocument,
      variables: { id: waiting.id, approve: true },
      refetchQueries: ["taskSubmissions", "households", "childTasks", "child"],
    })
      .then(() => toast.success(`“${title}” is done. Nice work, ${kid}!`))
      .catch((error) => toast.error(errorText(error, "Couldn't approve that")))
      .finally(() => setCompleting(false))
  }

  // Steps can be ticked from here too, as well as on the kid's own screen
  const tickStep = (index: number, done: boolean) =>
    apollo.mutate({ mutation: TickChecklistStepDocument, variables: { id, index, done } })
      .catch(() => toast.error("Couldn't tick that off"))

  const options: Option[] = [
    ...(waiting ? [
      { label: `Approve ${kid}'s “done”`, icon: "Check" as const, onSelect: review },
      { label: "Send it back", icon: "Reset" as const, onSelect: () => setSendBackOpen(true) },
    ] : [{ label: "Mark done", icon: "Check" as const, onSelect: markDone }]),
    // Only a task with a due date has one to put off
    ...(item.nextDueAt ? [{ label: "Snooze", icon: "Timer" as const, onSelect: () => setSnoozeOpen(true) }] : []),
    ...(canSkip ? [{ label: "Skip this time", icon: "TrackNext" as const, onSelect: skip }] : []),
    ...(canMute ? [{
      label: item.remindersMuted ? "Remind me about this again" : "Don't remind me about this",
      icon: "Bell" as const,
      onSelect: () => setMuted(!item.remindersMuted),
    }] : []),
    { label: "Edit", icon: "Pencil1", onSelect: () => setEditOpen(true) },
    { label: "Delete", icon: "Trash", onSelect: () => setTrashOpen(true), tone: "danger" },
  ]

  return (
    <Card style={[styles.card, item.pausedUntil && styles.paused]}>
      <View style={[styles.bar, { backgroundColor: barColor }]} />
      <View style={styles.row}>
        <Pressable
          style={styles.main}
          onPress={() => setShowDetails((open) => !open)}
          disabled={!canOpen}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails, disabled: !canOpen }}
        >
          <View style={[styles.titleRow, showDetails && styles.titleRowOpen]}>
            <Text
              style={styles.title}
              numberOfLines={showDetails ? undefined : 1}
              onTextLayout={(e) => {
                if (!showDetails) setTitleCutOff(e.nativeEvent.lines.some((line) => line.text.endsWith("…")) || e.nativeEvent.lines.length > 1)
              }}
            >
              {title}
            </Text>
            {canOpen && (
              <View style={showDetails && styles.chevronOpen}>
                <Icon name="ChevronDown" size={16} color={colors.muted} />
              </View>
            )}
          </View>
          <View style={styles.badges}>
            {item.pausedUntil
              ? <Badge icon="Pause">Paused until {shortDate(dayOf(item.pausedUntil))}</Badge>
              : <Badge tone={statusTone[status]} icon="Clock">{dueLabel(item)}</Badge>}
            {item.repeatLabel && <Badge icon={item.oneOff ? "Target" : "Loop"}>{item.repeatLabel}</Badge>}
            {item.private && <Badge icon="LockClosed">Private</Badge>}
            {assigneeLabel && (
              <Badge
                tone={assignedToMe ? "accent" : "neutral"}
                icon={item.rotation ? "Update" : assignees.length > 1 ? "Group" : "Person"}
              >
                {assigneeLabel}
              </Badge>
            )}
            {waiting && <Badge tone="ok" icon="Hand">{kid} says it&apos;s done</Badge>}
            {!waiting && steps.length > 0 && item.checklistDone.length > 0 && (
              <Badge>{item.checklistDone.length} of {steps.length} steps</Badge>
            )}
            {!!item.points && <Badge icon="Star">{item.points}</Badge>}
            {showHousehold && <Badge icon="Home">{item.household.name}</Badge>}
          </View>
        </Pressable>
        <View style={styles.actions}>
          <CheckButton checked={completing} onPress={markDone}
            label={waiting ? `Approve ${kid}'s “done” for ${title}` : `Mark ${title} done`} />
          <IconButton icon="DotsHorizontal" label={`Options for ${title}`} onPress={() => setMenuOpen(true)} />
        </View>
      </View>

      {showDetails && hasDetails && (
        <View style={styles.details}>
          {body && <Text style={styles.body}>{body}</Text>}
          {steps.length > 0 && (
            <View>
              {steps.map((step, index) => {
                const ticked = item.checklistDone.includes(index)
                return (
                  <Checkbox key={index} checked={ticked} onChange={() => tickStep(index, !ticked)}
                    label={<Text style={[styles.body, ticked && styles.stepDone]}>{step}</Text>} />
                )
              })}
            </View>
          )}
          {!!item.points && <Text style={styles.muted}>Earns {pointsLabel(item.points)} each time a kid does it</Text>}
          {lastDone && (
            <Text style={styles.muted}>
              Last done {shortDate(lastDone)} <Text style={styles.faint}>· {relativeDay(lastDone)}</Text>
            </Text>
          )}
          {lastDone && <ItemHistory id={id} />}
        </View>
      )}

      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} options={options} />
      <Modal open={trashOpen} onClose={() => setTrashOpen(false)} title="Delete task?">
        <DeleteItemForm id={id} title={title} />
      </Modal>
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit task">
        {editOpen && <EditItemForm id={id} />}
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

const useStyles = makeStyles(({ colors }) => ({
  card: { overflow: "hidden" },
  paused: { opacity: 0.6 },
  bar: { position: "absolute", top: 12, bottom: 12, left: 0, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14, paddingRight: 8, paddingLeft: 20 },
  main: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  titleRowOpen: { alignItems: "flex-start" },
  title: { ...text["15"], fontWeight: "500", color: colors.ink, flexShrink: 1 },
  chevronOpen: { marginTop: 3, transform: [{ rotate: "180deg" }] },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  actions: { flexDirection: "row", alignItems: "center" },
  details: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  body: { ...text.sm, color: colors.ink, opacity: 0.9 },
  muted: { ...text.sm, color: colors.muted },
  faint: { opacity: 0.7 },
  stepDone: { color: colors.muted, textDecorationLine: "line-through" },
}))

export default Item
