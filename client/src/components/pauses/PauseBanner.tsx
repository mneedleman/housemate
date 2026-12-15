import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { PauseIcon, Pencil1Icon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { EndPauseDocument, type PauseFragment } from "src/__generated__/types"
import { relativeDay, shortDate } from "src/utils/dateUtils"
import { useAuth } from "../auth/authContext"
import Modal from "../modal/Modal"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import PauseForm from "./PauseForm"
import { dayOf, pauseDates, todayInput, underway, usePauses } from "./pauseUtils"

const PauseRow = ({ pause }: { pause: PauseFragment }) => {
  const [editing, setEditing] = useState(false)
  const [endPause, { loading }] = useMutation(EndPauseDocument, { refetchQueries: ["pauses", "timelineItems"] })
  const started = underway(pause)
  const back = dayOf(pause.endsOn)
  back.setDate(back.getDate() + 1)
  const who = pause.household ? `${pause.household.name} is paused` : "You're away"

  const end = () =>
    endPause({ variables: { id: pause.id, today: todayInput() } })
      .then(() => toast.success(started ? "Welcome back! Tasks carry on from today" : "Pause canceled"))
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't end the pause"))

  return (
    <div className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-soft-ink">
        <PauseIcon />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-medium">
            {started ? `${who} until ${shortDate(dayOf(pause.endsOn))}` : `${who} ${pauseDates(pause)}`}
          </h2>
          <Badge tone={started ? "ok" : "accent"}>{started ? "Paused now" : `Starts ${relativeDay(dayOf(pause.startsOn))}`}</Badge>
        </div>
        <p className="mt-0.5 text-sm text-muted">
          Tasks due {started ? "meanwhile" : "then"} move to {shortDate(back)} or after, with no reminders.
        </p>
      </div>
      {pause.canEdit && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" loading={loading} onClick={end}>{started ? "I'm back" : "Cancel"}</Button>
          <Button variant="secondary" size="sm" icon={<Pencil1Icon />} onClick={() => setEditing(true)}>Edit</Button>
        </div>
      )}
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit pause">
        {editing && <PauseForm pause={pause} />}
      </Modal>
    </div>
  )
}

/** Your own pauses and your households', on the timeline, while they're coming up or under way. */
const PauseBanner = () => {
  const { currentUser } = useAuth()
  const pauses = usePauses().filter((pause) => pause.household || pause.user?.id === currentUser?.id)
  // A day's grace on the server: drop any that ended yesterday, here
  const current = pauses.filter((pause) => pause.endsOn >= todayInput())
  if (!current.length) return null

  return (
    <Card className="divide-y divide-line overflow-hidden border-accent/40 ring-1 ring-accent/20">
      {current.map((pause) => <PauseRow key={pause.id} pause={pause} />)}
    </Card>
  )
}

export default PauseBanner
