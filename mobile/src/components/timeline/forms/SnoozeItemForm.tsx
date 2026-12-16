import { useApolloClient, useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { SnoozeTimelineItemDocument, type TimelineItemFragment, UndoSnoozeTimelineItemDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { daysFromToday, fromDateInput, relativeDay, shortDate, startOfDay, toDate, toDateInput } from "@/utils/dateUtils"
import { firstName, listNames } from "@/utils/stringUtils"
import DateField from "../../forms/DateField"
import { useFieldStyles } from "../../forms/fieldStyles"
import { useModal } from "../../modal/modalContext"
import { toastSuggestion } from "../../suggestions/toastSuggestion"
import { toast } from "../../toast/toast"
import Button from "../../ui/Button"
import Icon from "../../ui/Icon"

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
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { colors } = useTheme()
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
        toast.withUndo(message, () => apollo.mutate({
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
    <View style={styles.form}>
      <View>
        <Text style={styles.title}>{title}</Text>
        {due && (
          <Text style={[styles.due, overdue && { color: colors.danger }]}>
            {overdue ? "Was due" : "Due"} {shortDate(due)} <Text style={styles.faint}>· {relativeDay(due)}</Text>
          </Text>
        )}
      </View>

      {someoneElses && (
        <View style={styles.warning}>
          <Icon name="ExclamationTriangle" size={16} color={colors.warn} />
          <Text style={styles.warningText}>This is assigned to {assigneeNames}. Snoozing it moves the due date for them too.</Text>
        </View>
      )}

      <View style={styles.presets}>
        {PRESETS.map(({ label, days }) => (
          <Button key={days} variant="secondary" style={styles.preset} disabled={loading || days < earliestDays}
            onPress={() => snoozeTo(daysAhead(days))}>
            <View style={styles.presetText}>
              <Text style={styles.presetLabel}>{label}</Text>
              <Text style={styles.presetDate}>{shortDate(daysAhead(days))}</Text>
            </View>
          </Button>
        ))}
      </View>

      <View>
        <Text style={fieldStyles.label}>Or pick a day</Text>
        <View style={styles.custom}>
          <View style={styles.flex}>
            <DateField value={customDate} onChange={setCustomDate} min={toDateInput(daysAhead(earliestDays))}
              accessibilityLabel="Snooze until" />
          </View>
          <Button loading={loading} disabled={!customDate} onPress={submitCustom}>Snooze</Button>
        </View>
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  title: { ...text["15"], fontWeight: "500", color: colors.ink },
  due: { ...text.sm, color: colors.muted, marginTop: 2 },
  faint: { opacity: 0.7 },
  warning: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 12, backgroundColor: colors.warnSoft, paddingHorizontal: 14, paddingVertical: 12 },
  warningText: { ...text.sm, color: colors.warn, flex: 1 },
  presets: { flexDirection: "row", gap: 8 },
  preset: { flex: 1, height: "auto", paddingVertical: 8, paddingHorizontal: 4 },
  presetText: { alignItems: "center", gap: 2 },
  presetLabel: { ...text.sm, fontWeight: "500", color: colors.ink },
  presetDate: { ...text.xs, color: colors.muted },
  custom: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
}))

export default SnoozeItemForm
