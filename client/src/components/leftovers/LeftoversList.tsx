import { useMutation } from "@apollo/client/react"
import { CheckIcon, ClockIcon, ExclamationTriangleIcon, ListBulletIcon, Pencil1Icon, TrashIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { AddShoppingItemDocument, type LeftoverFragment } from "src/__generated__/types"
import useToggle from "src/hooks/useToggle"
import { cn } from "src/utils/cn"
import { daysFromToday, relativeDay, shortDate, toDate, type Urgency, urgencyOf } from "src/utils/dateUtils"
import DropMenu, { type Option } from "../dropdown/DropMenu"
import Modal from "../modal/Modal"
import Badge from "../ui/Badge"
import { urgencyTone } from "../ui/urgencyTone"
import Card from "../ui/Card"
import CheckButton from "../ui/CheckButton"
import { toastWithUndo } from "src/utils/toastWithUndo"
import useRestore from "../recoveryBin/useRestore"
import DeleteLeftoverForm from "./DeleteLeftoverForm"
import EditLeftoverForm from "./EditLeftoverForm"
import useDeleteLeftover from "./useDeleteLeftover"

type Props = {
  leftovers: LeftoverFragment[]
}

const accent: Record<Urgency, string> = {
  overdue: "bg-danger-soft text-danger",
  soon: "bg-warn-soft text-warn",
  later: "bg-accent-soft text-accent-soft-ink",
}

// Long enough to see the check land before the card leaves the list
const EAT_DELAY_MS = 450

const trashLabel = (date: Date) => {
  const days = daysFromToday(date)
  if (days < 0) return `Past toss date · ${relativeDay(date)}`
  if (days === 0) return "Toss today"
  return `Toss ${relativeDay(date)}`
}

export const LeftoverCard = (leftover: LeftoverFragment) => {
  const { id, name, trashBy, useBy, allergens } = leftover
  const trash = toDate(trashBy)
  const best = toDate(useBy)
  const urgency = trash ? urgencyOf(trash, 1) : "later"
  const [editOpen, toggleEdit, setEditOpen] = useToggle()
  const [deleteOpen, toggleDelete, setDeleteOpen] = useToggle()
  const [eaten, setEaten] = useState(false)
  const [deleteLeftover] = useDeleteLeftover(id)
  const { restoreLeftover } = useRestore()
  const [addToShopping] = useMutation(AddShoppingItemDocument, { refetchQueries: ["shoppingList"] })

  // It's in the household's list (the same one as the leftover), or already was
  const shopFor = () =>
    addToShopping({ variables: { name } })
      .then(() => toast.success(`“${name}” is on the shopping list`))
      .catch(() => toast.error("Couldn't add it to the shopping list"))

  // Same removal as Delete, but no confirmation: eating it is the happy path
  const markEaten = () => {
    if (eaten) return
    setEaten(true)
    setTimeout(() => {
      deleteLeftover()
        .then(() => toastWithUndo(`Enjoy the ${name}!`, () => restoreLeftover(id), {
          undone: `“${name}” is back in the fridge`,
          failed: "Couldn't put that leftover back",
        }))
        .catch(() => {
          setEaten(false)
          toast.error("Couldn't mark that leftover eaten")
        })
    }, EAT_DELAY_MS)
  }

  // Leftovers are shared: anyone in the household can edit or clear them out
  const options: Option[] = [
    { label: "Mark eaten", icon: <CheckIcon />, onSelect: markEaten },
    { label: "Add to shopping list", icon: <ListBulletIcon />, onSelect: shopFor },
    { label: "Edit", icon: <Pencil1Icon />, onSelect: toggleEdit },
    { label: "Delete", icon: <TrashIcon />, onSelect: toggleDelete, tone: "danger" },
  ]

  return (
    <Card className={cn("flex items-center gap-4 py-4 pr-2 pl-4 transition-opacity duration-300", eaten && "opacity-60")}>
      {trash && (
        <div className={cn("flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl leading-none", accent[urgency])}>
          <span className="text-[10px] font-semibold uppercase tracking-wide">
            {trash.toLocaleDateString(undefined, { month: "short" })}
          </span>
          <span className="mt-1 text-xl font-semibold">{trash.getDate()}</span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-medium">{name}</h3>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {trash && (
            <Badge tone={urgencyTone[urgency]} icon={<TrashIcon className="h-3 w-3" />}>{trashLabel(trash)}</Badge>
          )}
          {best && <Badge icon={<ClockIcon className="h-3 w-3" />}>Best by {shortDate(best)}</Badge>}
          {allergens && (
            <Badge tone="warn" icon={<ExclamationTriangleIcon className="h-3 w-3" />}>{allergens}</Badge>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        <CheckButton checked={eaten} onClick={markEaten} label={`Mark ${name} eaten`} title="Eaten" />
        <DropMenu options={options} label={`Options for ${name}`} />
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit leftover">
        <EditLeftoverForm leftover={leftover} />
      </Modal>
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete leftover?">
        <DeleteLeftoverForm id={id} name={name} />
      </Modal>
    </Card>
  )
}

const LeftoversList = ({ leftovers }: Props) => (
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {leftovers.map((leftover) => <LeftoverCard key={leftover.id} {...leftover} />)}
  </div>
)

export default LeftoversList
