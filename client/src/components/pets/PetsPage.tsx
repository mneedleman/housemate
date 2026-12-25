import { useQuery } from "@apollo/client/react"
import { ChevronRightIcon, ExclamationTriangleIcon, HeartIcon, PaperPlaneIcon, PlusIcon, Share2Icon } from "@radix-ui/react-icons"
import { Link } from "react-router"
import { CareTripDocument, type PetFragment, PetsDocument } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import useToggle from "src/hooks/useToggle"
import { shortDate } from "src/utils/dateUtils"
import { shareText } from "src/utils/share"
import { useAuth } from "../auth/authContext"
import { useCreate } from "../layout/CreateContext"
import Modal from "../modal/Modal"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import EmptyState from "../ui/EmptyState"
import { SkeletonList } from "../ui/Skeleton"
import CareTripCard from "./CareTripCard"
import PetAvatar from "./PetAvatar"
import { petsCareText } from "./careText"
import { localDate, petSummary } from "./petUtils"
import PlanTripForm from "./PlanTripForm"

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

const PetCard = (pet: PetFragment) => {
  const { id, name, species, allergies, feeding, medications } = pet

  return (
    <Link to={`/pets/${id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-accent">
      <Card className="flex items-center gap-4 py-4 pr-3 pl-4 transition-colors hover:bg-raised/50">
        <PetAvatar species={species} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-medium">{name}</h3>
          <p className="truncate text-sm text-muted">{petSummary(pet)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {!!feeding.length && <Badge>{plural(feeding.length, "meal", "meals")}</Badge>}
            {!!medications.length && <Badge tone="accent">{plural(medications.length, "medication", "medications")}</Badge>}
            {allergies && (
              <Badge tone="warn" icon={<ExclamationTriangleIcon className="h-3 w-3" />} className="max-w-full truncate">{allergies}</Badge>
            )}
          </div>
        </div>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
      </Card>
    </Link>
  )
}

const PetsPage = () => {
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry (as on the leftovers page)
  const variables = { householdId: currentUser?.householdId }
  const options = { variables, skip: !currentUser, fetchPolicy: "cache-and-network" } as const
  const { data, loading } = useQuery(PetsDocument, options)
  const { data: tripData } = useQuery(CareTripDocument, options)
  const { openCreate } = useCreate()
  const [planOpen, togglePlan, setPlanOpen] = useToggle()
  // Paid for: without it, care info is still shared as text
  const canPlan = useFeature("care_sheet_links")

  if ((loading || !currentUser) && !data) return <SkeletonList count={2} />

  const pets = data?.pets ?? []
  const trip = tripData?.careTrip

  if (!pets.length) {
    return (
      <EmptyState
        icon={<HeartIcon />}
        title="No pets yet"
        description="Add your pets' feeding, meds and vet info so whoever's looking after them has it all in one place."
        action={<Button icon={<PlusIcon />} onClick={openCreate}>Add pet</Button>}
      />
    )
  }

  // As text, for a sitter who isn't on Housemate. With a trip planned, just its pets, and its dates
  // and note up top.
  const shareAll = () => {
    const shared = trip ? pets.filter((pet) => trip.pets.some((p) => p.id === pet.id)) : pets
    const intro = trip && [
      `Pet care, ${shortDate(localDate(trip.startsOn))} – ${shortDate(localDate(trip.endsOn))}`,
      trip.message,
    ].filter(Boolean).join("\n\n")
    shareText({ title: "Pet care info", text: petsCareText(shared, intro || undefined), copied: "Care info copied" })
  }

  return (
    <>
      {trip ? (
        <CareTripCard trip={trip} pets={pets} />
      ) : canPlan && (
        <Card className="mb-5 flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-medium">Going away?</h2>
            <p className="text-sm text-muted">Plan the trip and send your sitter a link to everything here.</p>
          </div>
          <Button variant="secondary" size="sm" icon={<PaperPlaneIcon />} onClick={togglePlan}>Plan a trip</Button>
        </Card>
      )}
      <div className="mb-3 flex justify-end">
        <Button variant="secondary" size="sm" icon={<Share2Icon />} onClick={shareAll}>
          {trip ? "Share trip care info" : "Share care info"}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {pets.map((pet) => <PetCard key={pet.id} {...pet} />)}
      </div>

      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Plan a trip" description="Your sitter gets a link to the care info for the pets you choose, no account needed.">
        <PlanTripForm pets={pets} />
      </Modal>
    </>
  )
}

export default PetsPage
