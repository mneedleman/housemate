import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { CheckIcon, Pencil1Icon, PlusIcon, TrashIcon } from "@radix-ui/react-icons"
import { type FormEvent, useState } from "react"
import { toast } from "react-toastify"
import {
  AddShoppingItemDocument,
  ClearBoughtShoppingItemsDocument,
  DeleteShoppingItemDocument,
  EditShoppingItemDocument,
  SetShoppingItemBoughtDocument,
  type ShoppingItemFragment,
  ShoppingListDocument,
} from "src/__generated__/types"
import { cn } from "src/utils/cn"
import { relativeDay, toDate } from "src/utils/dateUtils"
import { firstName } from "src/utils/stringUtils"
import { toastWithUndo } from "src/utils/toastWithUndo"
import { useAuth } from "../auth/authContext"
import DropMenu, { type Option } from "../dropdown/DropMenu"
import { fieldClass } from "../forms/fieldStyles"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import Button from "../ui/Button"
import Card from "../ui/Card"
import { SkeletonList } from "../ui/Skeleton"

const REFETCH = { refetchQueries: ["shoppingList"] }
const MAX_LENGTH = 200

const errorMessage = (error: unknown, fallback: string) => (CombinedGraphQLErrors.is(error) ? error.message : fallback)

const useNameOf = () => {
  const { currentUser } = useAuth()
  return (user: ShoppingItemFragment["addedBy"]) =>
    !user ? "Someone" : user.id === currentUser?.id ? "You" : firstName(user.name) || user.email
}

/** Name and note of an item, changed */
const EditItemForm = ({ item }: { item: ShoppingItemFragment }) => {
  const [name, setName] = useState(item.name)
  const [note, setNote] = useState(item.note ?? "")
  const [editItem, { loading }] = useMutation(EditShoppingItemDocument, REFETCH)
  const { close } = useModal()

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    editItem({ variables: { id: item.id, name, note } })
      .then(close)
      .catch((error) => toast.error(errorMessage(error, "Couldn't save that")))
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <input className={fieldClass} aria-label="What" value={name} maxLength={MAX_LENGTH} onChange={(e) => setName(e.target.value)} required />
      <input className={fieldClass} aria-label="Note" placeholder="Note: how many, which one" value={note} maxLength={MAX_LENGTH} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" loading={loading} className="self-end">Save</Button>
    </form>
  )
}

const ItemRow = ({ item }: { item: ShoppingItemFragment }) => {
  const nameOf = useNameOf()
  const [editing, setEditing] = useState(false)
  const [setBought, { loading }] = useMutation(SetShoppingItemBoughtDocument, REFETCH)
  const [deleteItem] = useMutation(DeleteShoppingItemDocument, REFETCH)
  const [addItem] = useMutation(AddShoppingItemDocument, REFETCH)
  const bought = !!item.boughtAt
  const boughtAt = toDate(item.boughtAt)

  const toggle = () =>
    setBought({ variables: { id: item.id, bought: !bought } })
      .catch((error) => toast.error(errorMessage(error, "Couldn't update that")))

  const remove = () =>
    deleteItem({ variables: { id: item.id } })
      .then(() => toastWithUndo(`Removed “${item.name}”`, () => addItem({ variables: { name: item.name, note: item.note } }), {
        undone: `“${item.name}” is back on the list`,
        failed: "Couldn't put it back",
      }))
      .catch((error) => toast.error(errorMessage(error, "Couldn't remove that")))

  const options: Option[] = [
    ...(bought ? [] : [{ label: "Edit", icon: <Pencil1Icon />, onSelect: () => setEditing(true) }]),
    { label: "Remove", icon: <TrashIcon />, onSelect: remove, tone: "danger" as const },
  ]

  return (
    <li className="flex items-center gap-2 py-1 pr-1 pl-3">
      <button
        type="button"
        onClick={toggle}
        disabled={loading}
        role="checkbox"
        aria-checked={bought}
        aria-label={bought ? `Put ${item.name} back on the list` : `Got ${item.name}`}
        className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
      >
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors",
            bought ? "border-ok bg-ok text-white" : "border-line group-hover:border-ok",
          )}
        >
          {bought && <CheckIcon className="h-4 w-4" />}
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2">
        <p className={cn("text-[15px] wrap-anywhere", bought && "text-muted line-through")}>
          {item.name}
          {item.note && <span className="text-muted"> · {item.note}</span>}
        </p>
        <p className="text-xs text-muted">
          {bought && boughtAt
            ? `${nameOf(item.boughtBy)} got it ${relativeDay(boughtAt)}`
            : `Added by ${nameOf(item.addedBy)}`}
        </p>
      </div>
      <DropMenu options={options} label={`Options for ${item.name}`} />
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit item">
        {editing && <EditItemForm item={item} />}
      </Modal>
    </li>
  )
}

/**
 * The household's shared shopping list: add what's needed, tick it off in the shop. Ticked
 * items stay under "Got it" for a couple of days (so a mistaken tick can be undone), and what's
 * bought often can be added again in one tap.
 */
const ShoppingPage = () => {
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry
  const householdId = currentUser?.householdId
  const { data, loading } = useQuery(ShoppingListDocument, {
    variables: { householdId },
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })
  const [addItem, { loading: adding }] = useMutation(AddShoppingItemDocument, REFETCH)
  const [clearBought, { loading: clearing }] = useMutation(ClearBoughtShoppingItemsDocument, REFETCH)
  const [name, setName] = useState("")
  const [note, setNote] = useState("")

  if ((loading || !currentUser) && !data) return <SkeletonList />

  const list = data?.shoppingList
  if (!list) {
    return <p className="text-muted">Join or create a household to share a shopping list.</p>
  }

  const already = name.trim() && list.toBuy.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())

  const add = (itemName: string, itemNote?: string) =>
    addItem({ variables: { name: itemName, note: itemNote || null, householdId } })
      .catch((error) => toast.error(errorMessage(error, "Couldn't add that")))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || already) return
    add(name, note).then(() => {
      setName("")
      setNote("")
    })
  }

  return (
    <div className="space-y-6">
      <Card className="p-3">
        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
          <input
            className={cn(fieldClass, "min-w-0 flex-1")}
            aria-label="Add an item"
            placeholder="Add an item, e.g. milk"
            value={name}
            maxLength={MAX_LENGTH}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
          <input
            className={cn(fieldClass, "min-w-0 sm:w-48")}
            aria-label="Note"
            placeholder="Note (optional)"
            value={note}
            maxLength={MAX_LENGTH}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
          />
          <Button type="submit" icon={<PlusIcon />} loading={adding} disabled={!name.trim() || !!already}>Add</Button>
        </form>
        {already && <p className="mt-2 px-1 text-sm text-muted">“{already.name}” is already on the list.</p>}
        {list.usual.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" aria-label="Add again">
            {list.usual.map((usual) => (
              <button
                key={usual}
                type="button"
                onClick={() => add(usual)}
                className="flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm text-muted transition-colors hover:border-accent hover:text-ink"
              >
                <PlusIcon className="h-3 w-3" />
                {usual}
              </button>
            ))}
          </div>
        )}
      </Card>

      <section aria-labelledby="to-buy">
        <h2 id="to-buy" className="mb-3 flex items-center gap-2 text-sm font-medium text-muted">
          To buy
          <span className="rounded-full bg-raised px-2 py-0.5 text-xs">{list.toBuy.length}</span>
        </h2>
        {list.toBuy.length ? (
          <Card>
            <ul className="divide-y divide-line">{list.toBuy.map((item) => <ItemRow key={item.id} item={item} />)}</ul>
          </Card>
        ) : (
          <p className="text-sm text-muted">Nothing to buy. Add what's running low and everyone in {list.household.name} will see it.</p>
        )}
      </section>

      {list.bought.length > 0 && (
        <section aria-labelledby="got-it">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="got-it" className="text-sm font-medium text-muted">Got it</h2>
            <Button
              variant="ghost"
              size="sm"
              loading={clearing}
              onClick={() => clearBought({ variables: { householdId } }).catch(() => toast.error("Couldn't clear those"))}
            >
              Clear
            </Button>
          </div>
          <Card>
            <ul className="divide-y divide-line">{list.bought.map((item) => <ItemRow key={item.id} item={item} />)}</ul>
          </Card>
        </section>
      )}
    </div>
  )
}

export default ShoppingPage
