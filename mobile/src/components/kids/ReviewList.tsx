import { useMutation, useQuery } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { ReviewTaskSubmissionDocument, type TaskSubmissionFragment, TaskSubmissionsDocument } from "@/__generated__/types"
import { makeStyles, text, tight, withAlpha } from "@/lib/theme"
import { relativeDay, timeOfDay, toDate } from "@/utils/dateUtils"
import Modal from "../modal/Modal"
import { toast } from "../toast/toast"
import Avatar from "../ui/Avatar"
import Button from "../ui/Button"
import Card from "../ui/Card"
import SendBackForm from "./SendBackForm"
import { errorText, pointsLabel } from "./kidUtils"

const Submission = ({ submission, first, onSendBack }: { submission: TaskSubmissionFragment, first: boolean, onSendBack: () => void }) => {
  const styles = useStyles()
  const [review, { loading }] = useMutation(ReviewTaskSubmissionDocument, {
    refetchQueries: ["taskSubmissions", "households", "children", "child", "childTasks"],
  })
  const { child, task } = submission
  const at = toDate(submission.submittedAt)
  const steps = task.checklist.length

  const approve = () =>
    review({ variables: { id: submission.id, approve: true } })
      .then(() => toast.success(`Nice work, ${child.name}! “${task.title}” is done${task.points ? ` (+${pointsLabel(task.points)})` : ""}`))
      .catch((error) => toast.error(errorText(error, "Couldn't approve that")))

  return (
    <View style={[styles.item, !first && styles.divider]}>
      <View style={styles.top}>
        <Avatar name={child.name} size="sm" />
        <View style={styles.flex}>
          <Text style={styles.body}>
            <Text style={styles.strong}>{child.name}</Text> says <Text style={styles.strong}>“{task.title}”</Text> is done
          </Text>
          <Text style={styles.muted}>
            {at && `${relativeDay(at)} at ${timeOfDay(at)}`}
            {steps > 0 && ` · ${task.checklistDone.length} of ${steps} steps ticked`}
            {task.points ? ` · ${pointsLabel(task.points)}` : ""}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button variant="secondary" size="sm" icon="Reset" style={styles.flex} onPress={onSendBack}>Send back</Button>
        <Button size="sm" icon="Check" loading={loading} style={styles.flex} onPress={approve}>Approve</Button>
      </View>
    </View>
  )
}

/**
 * Tasks kids say they've done, waiting for a grown-up to check: approve (it's marked done by
 * them, earning its points) or send back with a note. Renders nothing when there's nothing waiting.
 */
const ReviewList = ({ householdId, title = "Waiting for you to check" }: { householdId?: string | null, title?: string }) => {
  const styles = useStyles()
  const { data } = useQuery(TaskSubmissionsDocument, {
    variables: { householdId },
    skip: !householdId,
    fetchPolicy: "cache-and-network",
  })
  const [sendingBack, setSendingBack] = useState<TaskSubmissionFragment | null>(null)
  const submissions = data?.taskSubmissions ?? []
  if (!submissions.length) return null

  return (
    <View>
      <Text style={styles.heading} accessibilityRole="header">{title}</Text>
      <Card style={styles.card}>
        {submissions.map((submission, index) => (
          <Submission key={submission.id} submission={submission} first={index === 0} onSendBack={() => setSendingBack(submission)} />
        ))}
      </Card>
      <Modal open={!!sendingBack} onClose={() => setSendingBack(null)} title="Send it back?">
        {sendingBack && <SendBackForm submissionId={sendingBack.id} kidName={sendingBack.child.name ?? "them"} title={sendingBack.task.title} />}
      </Modal>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  heading: { ...text.base, ...tight(16), fontWeight: "600", color: colors.ink, marginBottom: 12 },
  card: { overflow: "hidden", borderColor: withAlpha(colors.accent, 0.3) },
  item: { gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  body: { ...text.sm, color: colors.ink },
  strong: { fontWeight: "500" },
  muted: { ...text.xs, color: colors.muted, marginTop: 2 },
  actions: { flexDirection: "row", gap: 8 },
}))

export default ReviewList
