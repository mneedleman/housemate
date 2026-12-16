import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { EndPauseDocument, type PauseFragment } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { relativeDay, shortDate } from "@/utils/dateUtils"
import Modal from "../modal/Modal"
import { toast } from "../toast/toast"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import Icon from "../ui/Icon"
import PauseForm from "./PauseForm"
import { dayOf, pauseDates, todayInput, underway, usePauses } from "./pauseUtils"

const PauseRow = ({ pause, first }: { pause: PauseFragment, first: boolean }) => {
  const styles = useStyles()
  const { colors } = useTheme()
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
    <View style={[styles.row, !first && styles.divider]}>
      <View style={styles.top}>
        <View style={styles.icon}><Icon name="Pause" size={15} color={colors.accentSoftInk} /></View>
        <View style={styles.flex}>
          <Text style={styles.title}>
            {started ? `${who} until ${shortDate(dayOf(pause.endsOn))}` : `${who} ${pauseDates(pause)}`}
          </Text>
          <View style={styles.badge}>
            <Badge tone={started ? "ok" : "accent"}>{started ? "Paused now" : `Starts ${relativeDay(dayOf(pause.startsOn))}`}</Badge>
          </View>
          <Text style={styles.muted}>
            Tasks due {started ? "meanwhile" : "then"} move to {shortDate(back)} or after, with no reminders.
          </Text>
        </View>
      </View>
      {pause.canEdit && (
        <View style={styles.actions}>
          <Button variant="ghost" size="sm" loading={loading} onPress={end}>{started ? "I'm back" : "Cancel"}</Button>
          <Button variant="secondary" size="sm" icon="Pencil1" onPress={() => setEditing(true)}>Edit</Button>
        </View>
      )}
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit pause">
        {editing && <PauseForm pause={pause} />}
      </Modal>
    </View>
  )
}

/** Your own pauses and your households', on the timeline, while they're coming up or under way. */
const PauseBanner = () => {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const pauses = usePauses().filter((pause) => pause.household || pause.user?.id === currentUser?.id)
  // A day's grace on the server: drop any that ended yesterday, here
  const current = pauses.filter((pause) => pause.endsOn >= todayInput())
  if (!current.length) return null

  return (
    <Card style={styles.card}>
      {current.map((pause, index) => <PauseRow key={pause.id} pause={pause} first={index === 0} />)}
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { overflow: "hidden", borderColor: withAlpha(colors.accent, 0.4) },
  row: { gap: 12, padding: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  top: { flexDirection: "row", gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  title: { ...text["15"], fontWeight: "500", color: colors.ink },
  badge: { flexDirection: "row" },
  muted: { ...text.sm, color: colors.muted },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
}))

export default PauseBanner
