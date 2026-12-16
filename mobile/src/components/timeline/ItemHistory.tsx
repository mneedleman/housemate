import { useQuery } from "@apollo/client/react"
import { Text, View } from "react-native"
import { type HistoryEntryFragment, TimelineItemHistoryDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { shortDate, toDate } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"
import { Skeleton } from "../ui/Skeleton"

/** "on time", "a day late", "on the day, after its time" */
const timing = ({ onTime, daysLate }: Pick<HistoryEntryFragment, "onTime" | "daysLate">) => {
  if (onTime === null || onTime === undefined) return null
  if (onTime) return "on time"
  if (!daysLate) return "a bit late"
  return daysLate === 1 ? "a day late" : `${daysLate} days late`
}

const Entry = ({ entry }: { entry: HistoryEntryFragment }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const at = toDate(entry.at)!
  const who = !entry.user ? "Someone" : entry.user.id === currentUser?.id ? "You" : firstName(entry.user.name) || entry.user.email
  const until = toDate(entry.snoozedUntil)
  const what = entry.kind === "DONE" ? "did it"
    : entry.kind === "SKIPPED" ? "skipped it"
    : `snoozed it${until ? ` to ${shortDate(until)}` : ""}`
  const when = timing(entry)

  return (
    <View style={styles.entry}>
      <Text style={styles.date}>{shortDate(at)}</Text>
      <Text style={styles.what}>
        {who} {what}
        {when && <Text style={{ color: when === "on time" ? colors.ok : colors.warn }}> · {when}</Text>}
      </Text>
    </View>
  )
}

/** The last few times a task was done, skipped or snoozed, and who by. Loaded when its details open. */
const ItemHistory = ({ id }: { id: string }) => {
  const styles = useStyles()
  const { data, loading } = useQuery(TimelineItemHistoryDocument, { variables: { id }, fetchPolicy: "cache-and-network" })
  const history = data?.timelineItem.history

  if (loading && !history) return <Skeleton height={40} />
  if (!history?.length) return null

  return (
    <View>
      <Text style={styles.heading}>HISTORY</Text>
      <View style={styles.list}>
        {history.map((entry) => <Entry key={entry.id} entry={entry} />)}
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  heading: { ...text.xs, fontWeight: "500", color: colors.muted, marginBottom: 4 },
  list: { gap: 4 },
  entry: { flexDirection: "row", gap: 12 },
  date: { ...text.sm, color: colors.muted, width: 56 },
  what: { ...text.sm, color: colors.ink, flex: 1, minWidth: 0 },
}))

export default ItemHistory
