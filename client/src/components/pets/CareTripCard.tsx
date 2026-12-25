import { useMutation } from "@apollo/client/react"
import { CalendarIcon, Link2Icon, MobileIcon, Pencil1Icon } from "@radix-ui/react-icons"
import { toast } from "react-toastify"
import { type CareTripFragment, EndCareTripDocument, type PetFragment } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import useToggle from "src/hooks/useToggle"
import { daysFromToday, relativeDay, shortDate } from "src/utils/dateUtils"
import { listNames } from "src/utils/stringUtils"
import Modal from "../modal/Modal"
import Avatar from "../ui/Avatar"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import { careSheetUrl, localDate } from "./petUtils"
import PlanTripForm from "./PlanTripForm"

type Props = {
  trip: CareTripFragment
  pets: PetFragment[]
  /** The household's kids, so editing can choose them (the Kids page) */
  kids?: { id: string, name: string }[]
}

/** Who's looking after the pets and kids while the household is away, and a link to hand them. */
const CareTripCard = ({ trip, pets, kids }: Props) => {
  const start = localDate(trip.startsOn)
  const end = localDate(trip.endsOn)
  const underway = daysFromToday(start) <= 0
  const names = [...trip.children.map((k) => k.name), ...trip.pets.map((p) => p.name)]
  const [editOpen, toggleEdit, setEditOpen] = useToggle()
  // Without it, a trip already planned can still be ended and its link copied
  const canEdit = useFeature("care_sheet_links")
  const [endTrip, { loading: ending }] = useMutation(EndCareTripDocument, { refetchQueries: ["careTrip"] })

  const copyLink = () =>
    navigator.clipboard.writeText(careSheetUrl(trip.shareToken))
      .then(() => toast.success(`Link copied. Send it to ${trip.sitterName}`))
      .catch(() => toast.error("Couldn't copy the link"))

  const end_ = () =>
    endTrip({ variables: { id: trip.id } })
      .then(() => toast.success(underway ? "Welcome home! The care sheet link no longer works" : "Trip canceled"))
      .catch(() => toast.error("Couldn't end the trip"))

  return (
    <Card className="mb-5 overflow-hidden border-accent/40 ring-1 ring-accent/20">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Avatar name={trip.sitterName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-medium">
              {trip.sitterName} is watching {names.length ? listNames(names) : "your pets"}
            </h2>
            <Badge tone={underway ? "ok" : "accent"}>{underway ? "Away now" : `Starts ${relativeDay(start)}`}</Badge>
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1">
              <CalendarIcon className="h-3.5 w-3.5" />
              {shortDate(start)} – {shortDate(end)}
            </span>
            {trip.sitterPhone && (
              <a href={`tel:${trip.sitterPhone}`} className="inline-flex items-center gap-1 hover:text-ink">
                <MobileIcon className="h-3.5 w-3.5" />
                {trip.sitterPhone}
              </a>
            )}
          </p>
        </div>
      </div>
      {trip.message && (
        <p className="border-t border-line px-4 py-3 text-sm whitespace-pre-line italic text-muted">“{trip.message}”</p>
      )}
      <div className="flex flex-col gap-2 border-t border-line p-4 sm:flex-row sm:justify-end">
        <Button variant="ghost" size="sm" loading={ending} onClick={end_}>{underway ? "End trip" : "Cancel trip"}</Button>
        {canEdit && <Button variant="secondary" size="sm" icon={<Pencil1Icon />} onClick={toggleEdit}>Edit</Button>}
        <Button variant="secondary" size="sm" icon={<Link2Icon />} onClick={copyLink}>Copy care sheet link</Button>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit trip">
        <PlanTripForm pets={pets} kids={kids} trip={trip} />
      </Modal>
    </Card>
  )
}

export default CareTripCard
