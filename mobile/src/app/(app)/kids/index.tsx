import { useQuery } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { CareTripDocument, type ChildFragment, ChildrenDocument, PetsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import useFeature from "@/hooks/useFeature"
import { kidsCareText } from "@/components/kids/kidCareText"
import { ageLabel, kidName, money, pointsLabel } from "@/components/kids/kidUtils"
import JoinKidForm from "@/components/kids/JoinKidForm"
import ReviewList from "@/components/kids/ReviewList"
import { useCreate } from "@/components/layout/createContext"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import CareTripCard from "@/components/pets/CareTripCard"
import { localDate } from "@/components/pets/petUtils"
import PlanTripForm from "@/components/pets/PlanTripForm"
import Avatar from "@/components/ui/Avatar"
import Badge from "@/components/ui/Badge"
import Button from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { shortDate } from "@/utils/dateUtils"
import { shareText } from "@/utils/share"

const KidCard = (kid: ChildFragment) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  const { id, name, age, hereToday, custody, openTaskCount, allowance } = kid
  const worth = allowance.balanceCents ? ` (${money(allowance.balanceCents)})` : ""
  return (
    <Card style={styles.kidCard}>
      <Pressable accessibilityRole="link" accessibilityLabel={name} onPress={() => router.push(`/kids/${id}`)}>
        {({ pressed }) => (
          <View style={[styles.kidTop, pressed && styles.pressed]}>
            <Avatar name={name} />
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              <Text style={styles.muted} numberOfLines={1}>
                {[ageLabel(age), `${openTaskCount} ${openTaskCount === 1 ? "task" : "tasks"}`].filter(Boolean).join(" · ")}
              </Text>
              {(!!custody || allowance.balance > 0) && (
                <View style={styles.badges}>
                  {!!custody && <Badge tone={hereToday ? "ok" : "neutral"}>{hereToday ? "Here today" : "At their other home"}</Badge>}
                  {allowance.balance > 0 && <Badge tone="accent" icon="Star">{pointsLabel(allowance.balance)}{worth}</Badge>}
                </View>
              )}
            </View>
            <Icon name="ChevronRight" size={16} color={colors.muted} />
          </View>
        )}
      </Pressable>
      <View style={styles.kidFoot}>
        <Button variant="ghost" size="sm" icon="Enter" block onPress={() => router.push(`/kid/${id}`)}>
          Open {kidName(name)}&apos;s tasks
        </Button>
      </View>
    </Card>
  )
}

/** The household's kids, tasks they've ticked off waiting to be checked, and babysitting */
export default function KidsScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const { openCreate } = useCreate()
  const householdId = currentUser?.householdId
  // Named explicitly so each household has its own cache entry
  const options = { variables: { householdId }, skip: !currentUser, fetchPolicy: "cache-and-network" } as const
  const { data, loading, refetch } = useQuery(ChildrenDocument, options)
  const { data: petsData } = useQuery(PetsDocument, options)
  const { data: tripData, refetch: refetchTrip } = useQuery(CareTripDocument, options)
  const [joinOpen, setJoinOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  // Paid for: babysitting links, and adding a kid with their other home's code
  const canPlan = useFeature("care_sheet_links")
  const canJoin = useFeature("two_homes")

  if ((loading || !currentUser) && !data) return <Page><SkeletonList count={2} /></Page>

  const kids = data?.children ?? []
  const pets = petsData?.pets ?? []
  const trip = tripData?.careTrip
  const joinModal = (
    <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Add with a code" description="For a kid who's already set up in their other home.">
      <JoinKidForm />
    </Modal>
  )

  if (!kids.length) {
    return (
      <Page onRefresh={refetch}>
        <EmptyState
          icon="Face"
          title="No kids yet"
          description="Add your kids to give them chores, let them tick things off on your phone, and track their allowance. They don't need an account."
          action={
            <View style={styles.emptyActions}>
              <Button icon="Plus" onPress={openCreate}>Add kid</Button>
              {canJoin && <Button variant="secondary" onPress={() => setJoinOpen(true)}>Add with a code</Button>}
            </View>
          }
        />
        {joinModal}
      </Page>
    )
  }

  // As text, for a babysitter who'd rather not open a link. With babysitting planned, just its kids,
  // with its dates and note up top.
  const tripKids = trip ? kids.filter((kid) => trip.children.some((k) => k.id === kid.id)) : []
  const shareAll = () => {
    const shared = tripKids.length ? tripKids : kids
    const intro = tripKids.length && trip ? [
      `Babysitting, ${shortDate(localDate(trip.startsOn))} – ${shortDate(localDate(trip.endsOn))}`,
      trip.message,
    ].filter(Boolean).join("\n\n") : undefined
    shareText({ title: "Care info for the kids", text: kidsCareText(shared, intro) })
  }

  return (
    <Page gap={12} onRefresh={() => Promise.all([refetch(), refetchTrip()])}>
      <ReviewList householdId={householdId} />

      {/* One trip at a time: one for the pets can take the kids too (Edit) */}
      {trip ? (
        <CareTripCard trip={trip} pets={pets} kids={kids} />
      ) : canPlan && (
        <Card style={styles.awayCard}>
          <View style={styles.flex}>
            <Text style={styles.name}>Babysitter coming?</Text>
            <Text style={styles.muted}>Send them a link to bedtimes, allergies and who to call. It stops working when you&apos;re back.</Text>
          </View>
          <Button variant="secondary" size="sm" icon="PaperPlane" onPress={() => setPlanOpen(true)}>Plan babysitting</Button>
        </Card>
      )}
      <View style={styles.shareRow}>
        {canJoin && <Button variant="ghost" size="sm" onPress={() => setJoinOpen(true)}>Add with a code</Button>}
        <Button variant="secondary" size="sm" icon="Share2" onPress={shareAll}>
          {tripKids.length ? "Share babysitting info" : "Share care info"}
        </Button>
      </View>
      {kids.map((kid) => <KidCard key={kid.id} {...kid} />)}

      {joinModal}
      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Plan babysitting"
        description="Your sitter gets a link to the care info for the kids you choose, no account needed.">
        <PlanTripForm pets={pets} kids={kids} forKids />
      </Modal>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  kidCard: { overflow: "hidden" },
  kidTop: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 16, paddingRight: 12, paddingLeft: 16 },
  kidFoot: { borderTopWidth: 1, borderTopColor: colors.line, padding: 6 },
  pressed: { backgroundColor: colors.raised },
  flex: { flex: 1, minWidth: 0 },
  name: { ...text["15"], fontWeight: "500", color: colors.ink },
  muted: { ...text.sm, color: colors.muted },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  awayCard: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, padding: 16 },
  shareRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  emptyActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
}))
