import { useQuery } from "@apollo/client/react"
import { ChevronRightIcon, EnterIcon, FaceIcon, PaperPlaneIcon, PlusIcon, Share2Icon } from "@radix-ui/react-icons"
import { Link } from "react-router"
import { CareTripDocument, type ChildFragment, ChildrenDocument, PetsDocument } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import useToggle from "src/hooks/useToggle"
import { shortDate } from "src/utils/dateUtils"
import { shareText } from "src/utils/share"
import { useAuth } from "../auth/authContext"
import { useCreate } from "../layout/CreateContext"
import Modal from "../modal/Modal"
import CareTripCard from "../pets/CareTripCard"
import PlanTripForm from "../pets/PlanTripForm"
import Avatar from "../ui/Avatar"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import EmptyState from "../ui/EmptyState"
import { SkeletonList } from "../ui/Skeleton"
import JoinKidForm from "./JoinKidForm"
import { kidsCareText } from "./kidCareText"
import { localDate } from "../pets/petUtils"
import ReviewList from "./ReviewList"
import { ageLabel, kidName, money, pointsLabel } from "./kidUtils"

const KidCard = (kid: ChildFragment) => {
  const { id, name, age, hereToday, custody, openTaskCount, allowance } = kid
  const worth = allowance.balanceCents ? ` (${money(allowance.balanceCents)})` : ""
  return (
    <Card className="flex flex-col overflow-hidden">
      <Link to={`/kids/${id}`} className="flex items-center gap-4 py-4 pr-3 pl-4 transition-colors hover:bg-raised/50">
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-medium">{name}</h3>
          <p className="truncate text-sm text-muted">
            {[ageLabel(age), `${openTaskCount} ${openTaskCount === 1 ? "task" : "tasks"}`].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {custody && <Badge tone={hereToday ? "ok" : "neutral"}>{hereToday ? "Here today" : "At their other home"}</Badge>}
            {allowance.balance > 0 && <Badge tone="accent">{pointsLabel(allowance.balance)}{worth}</Badge>}
          </div>
        </div>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
      </Link>
      <div className="border-t border-line p-2">
        <Link
          to={`/kids/${id}/tasks`}
          className="flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-medium text-accent hover:bg-accent-soft"
        >
          <EnterIcon /> Open {kidName(name)}'s tasks
        </Link>
      </div>
    </Card>
  )
}

/** The household's kids, tasks they've ticked off waiting to be checked, and babysitting. */
const KidsPage = () => {
  const { currentUser } = useAuth()
  const householdId = currentUser?.householdId
  const options = { variables: { householdId }, skip: !currentUser, fetchPolicy: "cache-and-network" } as const
  const { data, loading } = useQuery(ChildrenDocument, options)
  const { data: petsData } = useQuery(PetsDocument, options)
  const { data: tripData } = useQuery(CareTripDocument, options)
  const { openCreate } = useCreate()
  const [joinOpen, toggleJoin, setJoinOpen] = useToggle()
  const [planOpen, togglePlan, setPlanOpen] = useToggle()
  // Paid for: babysitting links, and adding a kid with their other home's code
  const canPlan = useFeature("care_sheet_links")
  const canJoin = useFeature("two_homes")

  if ((loading || !currentUser) && !data) return <SkeletonList count={2} />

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
      <>
        <EmptyState
          icon={<FaceIcon />}
          title="No kids yet"
          description="Add your kids to give them chores, let them tick things off on your phone, and track their allowance. They don't need an account."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon={<PlusIcon />} onClick={openCreate}>Add kid</Button>
              {canJoin && <Button variant="secondary" onClick={toggleJoin}>Add with a code</Button>}
            </div>
          }
        />
        {joinModal}
      </>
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
    shareText({ title: "Care info for the kids", text: kidsCareText(shared, intro), copied: "Care info copied" })
  }

  return (
    <div className="flex flex-col gap-6">
      <ReviewList householdId={householdId} />

      {/* One trip at a time: one for the pets can take the kids too (Edit) */}
      {trip ? (
        <CareTripCard trip={trip} pets={pets} kids={kids} />
      ) : canPlan && (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-medium">Babysitter coming?</h2>
            <p className="text-sm text-muted">Send them a link to bedtimes, allergies and who to call. It stops working when you're back.</p>
          </div>
          <Button variant="secondary" size="sm" icon={<PaperPlaneIcon />} onClick={togglePlan}>
            Plan babysitting
          </Button>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {kids.map((kid) => <KidCard key={kid.id} {...kid} />)}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {canJoin && <Button variant="ghost" size="sm" onClick={toggleJoin}>Add a kid with a code</Button>}
        <Button variant="secondary" size="sm" icon={<Share2Icon />} onClick={shareAll}>
          {tripKids.length ? "Share babysitting care info" : "Share care info"}
        </Button>
      </div>

      {joinModal}
      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Plan babysitting" description="Your sitter gets a link to the care info for the kids you choose, no account needed.">
        <PlanTripForm pets={pets} kids={kids} forKids />
      </Modal>
    </div>
  )
}

export default KidsPage
