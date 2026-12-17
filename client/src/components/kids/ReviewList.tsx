import { useMutation, useQuery } from "@apollo/client/react"
import { CheckIcon, ResetIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { ReviewTaskSubmissionDocument, type TaskSubmissionFragment, TaskSubmissionsDocument } from "src/__generated__/types"
import { relativeDay, timeOfDay, toDate } from "src/utils/dateUtils"
import Modal from "../modal/Modal"
import Avatar from "../ui/Avatar"
import Button from "../ui/Button"
import Card from "../ui/Card"
import SendBackForm from "./SendBackForm"
import { pointsLabel } from "./kidUtils"

const Submission = ({ submission, onSendBack }: { submission: TaskSubmissionFragment, onSendBack: () => void }) => {
  const [review, { loading }] = useMutation(ReviewTaskSubmissionDocument, {
    refetchQueries: ["taskSubmissions", "households", "children", "child", "childTasks"],
  })
  const { child, task } = submission
  const at = toDate(submission.submittedAt)
  const steps = task.checklist.length

  const approve = () =>
    review({ variables: { id: submission.id, approve: true } })
      .then(() => toast.success(`Nice work, ${child.name}! “${task.title}” is done${task.points ? ` (+${pointsLabel(task.points)})` : ""}`))
      .catch((error: Error) => toast.error(error.message || "Couldn't approve that"))

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar name={child.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-medium">{child.name}</span> says <span className="font-medium">“{task.title}”</span> is done
        </p>
        <p className="text-xs text-muted">
          {at && `${relativeDay(at)} at ${timeOfDay(at)}`}
          {steps > 0 && ` · ${task.checklistDone.length} of ${steps} steps ticked`}
          {task.points ? ` · ${pointsLabel(task.points)}` : ""}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" icon={<ResetIcon />} onClick={onSendBack}>Send back</Button>
        <Button size="sm" icon={<CheckIcon />} loading={loading} onClick={approve}>Approve</Button>
      </div>
    </li>
  )
}

/**
 * Tasks kids say they've done, waiting for a grown-up to check: approve (it's marked done by
 * them, earning its points) or send back with a note. Renders nothing when there's nothing waiting.
 */
const ReviewList = ({ householdId, title = "Waiting for you to check" }: { householdId?: string | null, title?: string }) => {
  const { data } = useQuery(TaskSubmissionsDocument, {
    variables: { householdId },
    skip: !householdId,
    fetchPolicy: "cache-and-network",
  })
  const [sendingBack, setSendingBack] = useState<TaskSubmissionFragment | null>(null)
  const submissions = data?.taskSubmissions ?? []
  if (!submissions.length) return null

  return (
    <section>
      <h2 className="mb-3 text-base font-semibold tracking-tight">{title}</h2>
      <Card className="overflow-hidden ring-1 ring-accent/20">
        <ul className="divide-y divide-line">
          {submissions.map((submission) => (
            <Submission key={submission.id} submission={submission} onSendBack={() => setSendingBack(submission)} />
          ))}
        </ul>
      </Card>
      <Modal open={!!sendingBack} onClose={() => setSendingBack(null)} title="Send it back?">
        {sendingBack && <SendBackForm submissionId={sendingBack.id} kidName={sendingBack.child.name ?? "them"} title={sendingBack.task.title} />}
      </Modal>
    </section>
  )
}

export default ReviewList
