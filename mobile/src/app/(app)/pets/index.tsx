import { useQuery } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { CareTripDocument, type PetFragment, PetsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import useFeature from "@/hooks/useFeature"
import { useCreate } from "@/components/layout/createContext"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import CareTripCard from "@/components/pets/CareTripCard"
import { petsCareText } from "@/components/pets/careText"
import PetAvatar from "@/components/pets/PetAvatar"
import { localDate, petSummary } from "@/components/pets/petUtils"
import PlanTripForm from "@/components/pets/PlanTripForm"
import Badge from "@/components/ui/Badge"
import Button from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { shortDate } from "@/utils/dateUtils"
import { shareText } from "@/utils/share"

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

const PetCard = (pet: PetFragment) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  const { id, name, species, allergies, feeding, medications } = pet
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={name} onPress={() => router.push(`/pets/${id}`)}>
      {({ pressed }) => (
        <Card style={[styles.petCard, pressed && styles.pressed]}>
          <PetAvatar species={species} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            <Text style={styles.muted} numberOfLines={1}>{petSummary(pet)}</Text>
            <View style={styles.badges}>
              {!!feeding.length && <Badge>{plural(feeding.length, "meal", "meals")}</Badge>}
              {!!medications.length && <Badge tone="accent">{plural(medications.length, "medication", "medications")}</Badge>}
              {!!allergies && <Badge tone="warn" icon="ExclamationTriangle">{allergies}</Badge>}
            </View>
          </View>
          <Icon name="ChevronRight" size={16} color={colors.muted} />
        </Card>
      )}
    </Pressable>
  )
}

export default function PetsScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const { openCreate } = useCreate()
  // Named explicitly so each household has its own cache entry
  const options = { variables: { householdId: currentUser?.householdId }, skip: !currentUser, fetchPolicy: "cache-and-network" } as const
  const { data, loading, refetch } = useQuery(PetsDocument, options)
  const { data: tripData, refetch: refetchTrip } = useQuery(CareTripDocument, options)
  const [planOpen, setPlanOpen] = useState(false)
  // Paid for: without it, care info is still shared as text
  const canPlan = useFeature("care_sheet_links")

  if ((loading || !currentUser) && !data) return <Page><SkeletonList count={2} /></Page>

  const pets = data?.pets ?? []
  const trip = tripData?.careTrip

  if (!pets.length) {
    return (
      <Page onRefresh={refetch}>
        <EmptyState
          icon="Heart"
          title="No pets yet"
          description="Add your pets' feeding, meds and vet info so whoever's looking after them has it all in one place."
          action={<Button icon="Plus" onPress={openCreate}>Add pet</Button>}
        />
      </Page>
    )
  }

  // As text, for a sitter who isn't on No Butler. With a trip planned, just its pets, and its
  // dates and note up top.
  const shareAll = () => {
    const shared = trip ? pets.filter((pet) => trip.pets.some((p) => p.id === pet.id)) : pets
    const intro = trip && [
      `Pet care, ${shortDate(localDate(trip.startsOn))} – ${shortDate(localDate(trip.endsOn))}`,
      trip.message,
    ].filter(Boolean).join("\n\n")
    shareText({ title: "Pet care info", text: petsCareText(shared, intro || undefined) })
  }

  return (
    <Page gap={12} onRefresh={() => Promise.all([refetch(), refetchTrip()])}>
      {trip ? (
        <CareTripCard trip={trip} pets={pets} />
      ) : canPlan && (
        <Card style={styles.awayCard}>
          <View style={styles.flex}>
            <Text style={styles.name}>Going away?</Text>
            <Text style={styles.muted}>Plan the trip and send your sitter a link to everything here.</Text>
          </View>
          <Button variant="secondary" size="sm" icon="PaperPlane" onPress={() => setPlanOpen(true)}>Plan a trip</Button>
        </Card>
      )}
      <View style={styles.shareRow}>
        <Button variant="secondary" size="sm" icon="Share2" onPress={shareAll}>{trip ? "Share trip care info" : "Share care info"}</Button>
      </View>
      {pets.map((pet) => <PetCard key={pet.id} {...pet} />)}

      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Plan a trip"
        description="Your sitter gets a link to the care info for the pets you choose, no account needed.">
        <PlanTripForm pets={pets} />
      </Modal>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  petCard: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 16, paddingRight: 12, paddingLeft: 16 },
  pressed: { backgroundColor: colors.raised },
  flex: { flex: 1, minWidth: 0 },
  name: { ...text["15"], fontWeight: "500", color: colors.ink },
  muted: { ...text.sm, color: colors.muted },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  awayCard: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, padding: 16, marginBottom: 8 },
  shareRow: { alignItems: "flex-end" },
}))
