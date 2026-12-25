import type { ApolloClient } from "@apollo/client"
import { CombinedGraphQLErrors } from "@apollo/client"
import { File, Paths } from "expo-file-system"
import { useSyncExternalStore } from "react"
import {
  AddShoppingItemDocument,
  ClearBoughtShoppingItemsDocument,
  type CurrentUserQuery,
  CurrentUserDocument,
  DeleteShoppingItemDocument,
  EditShoppingItemDocument,
  SetShoppingItemBoughtDocument,
  type ShoppingItemFragment,
  type ShoppingListQuery,
  ShoppingListDocument,
} from "@/__generated__/types"
import { isConnectionError } from "@/lib/connection"
import { newRequestId } from "@/utils/requestId"
import { toast } from "../toast/toast"

/*
 * The shopping list works without a connection. Changes go into an outbox kept on this phone,
 * show at once over the list last fetched, and are sent in order once the API can be reached.
 * The list last fetched, and who was signed in, are kept too, so the list opens with no
 * connection, even after the app was closed. Logging out clears both (clearOfflineData).
 */

// --- Storage on this phone ----------------------------------------------------------------------

// Files in the app's documents, which the system doesn't clear. Small, so read and written at once.
const SNAPSHOT_KEY = "offline-shopping.json"
const OUTBOX_KEY = "offline-outbox.json"

const read = <T>(key: string): T | null => {
  try {
    const file = new File(Paths.document, key)
    return file.exists ? (JSON.parse(file.textSync()) as T) : null
  } catch {
    return null
  }
}

const write = (key: string, value: unknown) => {
  try {
    const file = new File(Paths.document, key)
    if (!file.exists) file.create()
    file.writeSync(JSON.stringify(value))
  } catch {
    // Out of space: it still works until the app is closed
  }
}

const remove = (key: string) => {
  try {
    const file = new File(Paths.document, key)
    if (file.exists) file.delete()
  } catch {
    // Nothing was kept
  }
}

// --- The list last fetched ----------------------------------------------------------------------

type HouseholdVariable = string | null | undefined
type Snapshot = { currentUser: CurrentUserQuery, householdId: HouseholdVariable, shoppingList: ShoppingListQuery }

/** Keeps who's signed in and their household's list, as last fetched, for opening with no connection */
export const saveSnapshot = (apollo: ApolloClient, householdId: HouseholdVariable) => {
  const currentUser = apollo.readQuery({ query: CurrentUserDocument })
  const shoppingList = apollo.readQuery({ query: ShoppingListDocument, variables: { householdId } })
  if (currentUser?.currentUser && shoppingList) write(SNAPSHOT_KEY, { currentUser, householdId, shoppingList } satisfies Snapshot)
}

/** Puts what was kept back into the cache, before anything is fetched */
export const restoreSnapshot = (apollo: ApolloClient) => {
  const snapshot = read<Snapshot>(SNAPSHOT_KEY)
  if (!snapshot) return
  try {
    apollo.writeQuery({ query: CurrentUserDocument, data: snapshot.currentUser })
    apollo.writeQuery({ query: ShoppingListDocument, variables: { householdId: snapshot.householdId }, data: snapshot.shoppingList })
  } catch {
    // Kept by an older version, in another shape: it's fetched instead
    remove(SNAPSHOT_KEY)
  }
}

// --- The outbox ---------------------------------------------------------------------------------

type Person = ShoppingItemFragment["addedBy"]

/** A change not yet sent. `sent` ones are waiting for the list to be fetched again. */
export type Op = { key: string, sent?: boolean } & (
  | { kind: "add", tempId: string, name: string, note: string | null, householdId: HouseholdVariable, at: string }
  | { kind: "edit", id: string, name: string, note: string | null }
  | { kind: "bought", id: string, bought: boolean, at: string }
  | { kind: "delete", id: string }
  | { kind: "clear", householdId: HouseholdVariable }
)

type Outbox = { userId: string, me: Person, ops: Op[] }

let outbox: Outbox | null = read<Outbox>(OUTBOX_KEY)
const listeners = new Set<() => void>()
const NO_OPS: Op[] = []

const setOutbox = (value: Outbox | null) => {
  outbox = value?.ops.length ? value : null
  if (outbox) write(OUTBOX_KEY, outbox)
  else remove(OUTBOX_KEY)
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const getOps = () => outbox?.ops ?? NO_OPS

/** The changes still to send, kept up to date */
export const useOutbox = () => useSyncExternalStore(subscribe, getOps)

/** Forgets the kept list and any changes not yet sent: on logging out, or when the session ends */
export const clearOfflineData = () => {
  remove(SNAPSHOT_KEY)
  setOutbox(null)
}

const TEMP = "offline-"
const isTemp = (id: string) => id.startsWith(TEMP)

type Change = Op extends infer T ? T extends Op ? Omit<T, "key" | "sent" | "tempId" | "at"> : never : never

/** Adds a change to the outbox, for `me`; a new item gets a stand-in id until it's sent */
const enqueue = (me: NonNullable<Person>, change: Change) => {
  const at = new Date().toISOString()
  const op = { ...change, key: newRequestId(), at, ...(change.kind === "add" ? { tempId: TEMP + newRequestId() } : {}) } as Op
  // Someone else's changes can't be sent for them: they're dropped (see flush)
  const ops = outbox?.userId === me.id ? outbox.ops : []
  setOutbox({ userId: me.id, me, ops: [...ops, op] })
}

// --- The list as it will be ---------------------------------------------------------------------

type List = NonNullable<ShoppingListQuery["shoppingList"]>

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const forHousehold = (op: { householdId: HouseholdVariable }, list: List) => !op.householdId || op.householdId === list.household.id

/** The list fetched, with the changes not yet sent made to it, as the server will make them */
export const withPending = (list: List, ops: Op[], me: Person): List => {
  let { toBuy, bought, usual } = list
  const update = (id: string, change: (item: ShoppingItemFragment) => ShoppingItemFragment) => {
    toBuy = toBuy.map((item) => (item.id === id ? change(item) : item))
    bought = bought.map((item) => (item.id === id ? change(item) : item))
  }

  for (const op of ops) {
    switch (op.kind) {
      case "add":
        // As on the server: already there to buy, it's left as it is
        if (!forHousehold(op, list) || toBuy.some((item) => sameName(item.name, op.name))) break
        toBuy = [...toBuy, { __typename: "ShoppingItem", id: op.tempId, name: op.name.trim(), note: op.note, createdAt: op.at, boughtAt: null, addedBy: me, boughtBy: null } as ShoppingItemFragment]
        usual = usual.filter((name) => !sameName(name, op.name))
        break
      case "edit":
        update(op.id, (item) => ({ ...item, name: op.name, note: op.note }))
        break
      case "bought": {
        const item = [...toBuy, ...bought].find((each) => each.id === op.id)
        if (!item || !!item.boughtAt === op.bought) break
        const moved = op.bought ? { ...item, boughtAt: op.at, boughtBy: me } : { ...item, boughtAt: null, boughtBy: null }
        toBuy = op.bought ? toBuy.filter((each) => each.id !== op.id) : [...toBuy, moved]
        bought = op.bought ? [moved, ...bought] : bought.filter((each) => each.id !== op.id)
        break
      }
      case "delete":
        toBuy = toBuy.filter((item) => item.id !== op.id)
        bought = bought.filter((item) => item.id !== op.id)
        break
      case "clear":
        if (forHousehold(op, list)) bought = []
        break
    }
  }
  return { ...list, toBuy, bought, usual }
}

// --- Sending ------------------------------------------------------------------------------------

const send = (apollo: ApolloClient, op: Op, id: string | undefined) => {
  switch (op.kind) {
    case "add":
      return apollo.mutate({ mutation: AddShoppingItemDocument, variables: { name: op.name, note: op.note, householdId: op.householdId } })
        .then((result) => result.data?.addShoppingItem.id)
    case "edit":
      return apollo.mutate({ mutation: EditShoppingItemDocument, variables: { id: id!, name: op.name, note: op.note } })
    case "bought":
      return apollo.mutate({ mutation: SetShoppingItemBoughtDocument, variables: { id: id!, bought: op.bought } })
    case "delete":
      return apollo.mutate({ mutation: DeleteShoppingItemDocument, variables: { id: id! } })
    case "clear":
      return apollo.mutate({ mutation: ClearBoughtShoppingItemsDocument, variables: { householdId: op.householdId } })
  }
}

const failure: Record<Op["kind"], string> = {
  add: "Couldn't add",
  edit: "Couldn't save",
  bought: "Couldn't update",
  delete: "Couldn't remove",
  clear: "Couldn't clear",
}

let flushing: Promise<void> | null = null
// A change made while sending goes out straight after
let again = false

/**
 * Sends the changes in the outbox, in order, as `userId`. One with no answer stops it, to try the
 * rest later; one refused (say, an item a housemate removed meanwhile) is dropped, saying so. Then
 * the list is fetched again, and what was sent leaves the outbox.
 */
export const flush = (apollo: ApolloClient, userId: string | undefined): Promise<void> => {
  if (flushing) {
    again = true
    return flushing
  }
  flushing = run(apollo, userId).finally(() => {
    flushing = null
    if (again) {
      again = false
      flush(apollo, userId)
    }
  })
  return flushing
}

const run = async (apollo: ApolloClient, userId: string | undefined) => {
  if (!outbox || !userId) return
  // Left by someone else who was signed in here: not sent as this person
  if (outbox.userId !== userId) return setOutbox(null)

  const ids = new Map<string, string>()
  const dropped = new Set<string>()
  const ops = [...outbox.ops]
  for (const [i, op] of ops.entries()) {
    if (op.sent) continue
    const id = "id" in op ? (ids.get(op.id) ?? op.id) : undefined
    // About an item that never made it to the server
    if (id && (dropped.has(id) || isTemp(id))) {
      ops[i] = { ...op, sent: true }
      continue
    }
    try {
      const result = await send(apollo, op, id)
      if (op.kind === "add" && typeof result === "string") ids.set(op.tempId, result)
      ops[i] = { ...op, sent: true }
    } catch (error) {
      if (isConnectionError(error)) break
      ops[i] = { ...op, sent: true }
      if (op.kind === "add") dropped.add(op.tempId)
      // Already gone is what was wanted
      if (op.kind !== "delete") {
        const message = CombinedGraphQLErrors.is(error) ? `: ${error.message}` : ""
        toast.error(`${failure[op.kind]}${"name" in op ? ` “${op.name}”` : ""}${message}`)
      }
    }
  }

  // Later changes to an item added offline now name it by its real id
  const named = ops.map((op) => ("id" in op && ids.has(op.id) ? { ...op, id: ids.get(op.id)! } : op))
  const fetched = ops.some((op) => op.sent) &&
    await apollo.refetchQueries({ include: [ShoppingListDocument] }).then(() => true, () => false)
  // Changes made while these were sending stay
  const added = outbox?.ops.slice(ops.length) ?? []
  setOutbox(outbox && { ...outbox, ops: [...(fetched ? named.filter((op) => !op.sent) : named), ...added] })
}

// --- Changes, from the page ---------------------------------------------------------------------

/** The changes the page makes, each kept and shown at once, then sent */
export const shoppingActions = (apollo: ApolloClient, me: NonNullable<Person>, householdId: HouseholdVariable) => {
  const change = (value: Change) => {
    enqueue(me, value)
    flush(apollo, me.id)
  }
  return {
    add: (name: string, note?: string | null) => change({ kind: "add", name: name.trim(), note: note?.trim() || null, householdId }),
    edit: (id: string, name: string, note: string | null) => change({ kind: "edit", id, name: name.trim(), note: note?.trim() || null }),
    setBought: (id: string, bought: boolean) => change({ kind: "bought", id, bought }),
    remove: (id: string) => change({ kind: "delete", id }),
    clearBought: () => change({ kind: "clear", householdId }),
  }
}

export type ShoppingActions = ReturnType<typeof shoppingActions>
