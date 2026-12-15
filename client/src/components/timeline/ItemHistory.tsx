import { useQuery } from "@apollo/client/react"
import { type HistoryEntryFragment, TimelineItemHistoryDocument } from "src/__generated__/types"
import { shortDate, toDate } from "src/utils/dateUtils"
import { firstName } from "src/utils/stringUtils"
import { useAuth } from "../auth/authContext"
import { Skeleton } from "../ui/Skeleton"

/** "on time", "a day late", "on the day, after its time" */
const timing = ({ onTime, daysLate }: Pick<HistoryEntryFragment, "onTime" | "daysLate">) => {
  if (onTime === null || onTime === undefined) return null
  if (onTime) return "on time"
  if (!daysLate) return "a bit late"
  return daysLate === 1 ? "a day late" : `${daysLate} days late`
}

const Entry = ({ entry }: { entry: HistoryEntryFragment }) => {
  const { currentUser } = useAuth()
  const at = toDate(entry.at)!
  const who = !entry.user ? "Someone" : entry.user.id === currentUser?.id ? "You" : firstName(entry.user.name) || entry.user.email
  const until = toDate(entry.snoozedUntil)
  const what = entry.kind === "DONE" ? "did it"
    : entry.kind === "SKIPPED" ? "skipped it"
    : `snoozed it${until ? ` to ${shortDate(until)}` : ""}`
  const when = timing(entry)

  return (
    <li className="flex items-baseline gap-3">
      <span className="w-14 shrink-0 text-muted">{shortDate(at)}</span>
      <span className="min-w-0">
        {who} {what}
        {when && <span className={when === "on time" ? "text-ok" : "text-warn"}> · {when}</span>}
      </span>
    </li>
  )
}

/** The last few times a task was done, skipped or snoozed, and who by. Loaded when its details open. */
const ItemHistory = ({ id }: { id: string }) => {
  const { data, loading } = useQuery(TimelineItemHistoryDocument, { variables: { id }, fetchPolicy: "cache-and-network" })
  const history = data?.timelineItem.history

  if (loading && !history) return <Skeleton className="h-10 w-full" />
  if (!history?.length) return null

  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted uppercase">History</p>
      <ul className="space-y-1">
        {history.map((entry) => <Entry key={entry.id} entry={entry} />)}
      </ul>
    </div>
  )
}

export default ItemHistory
