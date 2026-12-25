import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import { type CareTripFragment, EndCareTripDocument, type PetFragment } from "@/__generated__/types"
import useFeature from "@/hooks/useFeature"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { daysFromToday, relativeDay, shortDate } from "@/utils/dateUtils"
import { copyText } from "@/utils/share"
import { listNames } from "@/utils/stringUtils"
import Modal from "../modal/Modal"
import { toast } from "../toast/toast"
import Avatar from "../ui/Avatar"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import Icon from "../ui/Icon"
import { careSheetUrl, localDate } from "./petUtils"
import PlanTripForm from "./PlanTripForm"

/** Who's looking after the pets and kids while the household is away, and a link to hand them */
type Props = {
  trip: CareTripFragment
  pets: PetFragment[]
  /** The household's kids, so editing can choose them (the Kids page) */
  kids?: { id: string, name: string }[]
}

const CareTripCard = ({ trip, pets, kids }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const start = localDate(trip.startsOn)
  const end = localDate(trip.endsOn)
  const underway = daysFromToday(start) <= 0
  const names = [...trip.children.map((k) => k.name), ...trip.pets.map((p) => p.name)]
  const [editOpen, setEditOpen] = useState(false)
  // Without it, a trip already planned can still be ended and its link copied
  const canEdit = useFeature("care_sheet_links")
  const [endTrip, { loading: ending }] = useMutation(EndCareTripDocument, { refetchQueries: ["careTrip"] })

  const endIt = () =>
    endTrip({ variables: { id: trip.id } })
      .then(() => toast.success(underway ? "Welcome home! The care sheet link no longer works" : "Trip canceled"))
      .catch(() => toast.error("Couldn't end the trip"))

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <Avatar name={trip.sitterName} />
        <View style={styles.flex}>
          <Text style={styles.title}>{trip.sitterName} is watching {names.length ? listNames(names) : "everyone"}</Text>
          <View style={styles.badge}>
            <Badge tone={underway ? "ok" : "accent"}>{underway ? "Away now" : `Starts ${relativeDay(start)}`}</Badge>
          </View>
          <View style={styles.meta}>
            <View style={styles.metaItem}>
              <Icon name="Calendar" size={14} color={colors.muted} />
              <Text style={styles.muted}>{shortDate(start)} – {shortDate(end)}</Text>
            </View>
            {!!trip.sitterPhone && (
              <Pressable style={styles.metaItem} accessibilityRole="link" onPress={() => Linking.openURL(`tel:${trip.sitterPhone}`)}>
                <Icon name="Mobile" size={14} color={colors.muted} />
                <Text style={styles.muted}>{trip.sitterPhone}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
      {!!trip.message && <Text style={styles.message}>“{trip.message}”</Text>}
      <View style={styles.actions}>
        <Button variant="secondary" size="sm" icon="Link2" block
          onPress={() => copyText(careSheetUrl(trip.shareToken), `Link copied. Send it to ${trip.sitterName}`)}>
          Copy care sheet link
        </Button>
        <View style={styles.actionRow}>
          {canEdit && <Button variant="secondary" size="sm" icon="Pencil1" style={styles.flex} onPress={() => setEditOpen(true)}>Edit</Button>}
          <Button variant="ghost" size="sm" loading={ending} style={styles.flex} onPress={endIt}>{underway ? "End trip" : "Cancel trip"}</Button>
        </View>
      </View>
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit trip">
        <PlanTripForm pets={pets} kids={kids} trip={trip} />
      </Modal>
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { overflow: "hidden", borderColor: withAlpha(colors.accent, 0.4) },
  top: { flexDirection: "row", gap: 12, padding: 16 },
  flex: { flex: 1, minWidth: 0 },
  title: { ...text["15"], fontWeight: "500", color: colors.ink },
  badge: { marginTop: 6 },
  meta: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4, marginTop: 6 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  muted: { ...text.sm, color: colors.muted },
  message: {
    ...text.sm, fontStyle: "italic", color: colors.muted, borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: 16, paddingVertical: 12,
  },
  actions: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, padding: 16 },
  actionRow: { flexDirection: "row", gap: 8 },
}))

export default CareTripCard
