import { useApolloClient, useQuery } from "@apollo/client/react"
import { useEffect, useMemo } from "react"
import { ShoppingListDocument } from "src/__generated__/types"
import { onReconnect } from "src/utils/connection"
import { useAuth } from "../auth/authContext"
import { flush, saveSnapshot, shoppingActions, useOutbox, withPending } from "./offlineShopping"

/** The current household's list as fetched, or as last fetched when there's no connection */
const useFetchedList = () => {
  const apollo = useApolloClient()
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry
  const householdId = currentUser?.householdId
  const variables = { householdId }
  const { data, loading } = useQuery(ShoppingListDocument, {
    variables,
    skip: !currentUser?.householdId,
    fetchPolicy: "cache-and-network",
  })
  // A failed fetch leaves no data, but the cache still has the list from before
  const fetched = data ?? (currentUser ? apollo.readQuery({ query: ShoppingListDocument, variables }) : null)
  return { apollo, currentUser, householdId, data, fetched, loading }
}

/**
 * Keeps the shopping list ready for when there's no connection, from anywhere in the app: it's
 * fetched, kept on this device, and changes made offline are sent once the connection's back.
 */
export const useShoppingSync = () => {
  const { apollo, currentUser, householdId, data } = useFetchedList()
  const userId = currentUser?.id

  useEffect(() => {
    if (data) saveSnapshot(apollo, householdId)
  }, [apollo, data, householdId])

  // Anything left from last time goes now, then again each time the connection comes back
  useEffect(() => {
    if (!userId) return
    flush(apollo, userId)
    return onReconnect(() => { flush(apollo, userId) })
  }, [apollo, userId])
}

/** The shopping list with changes not yet sent made to it, and the changes the page can make */
export const useShoppingList = () => {
  const { apollo, currentUser, householdId, fetched, loading } = useFetchedList()
  const ops = useOutbox()
  const me = !currentUser ? null : { __typename: "User" as const, id: currentUser.id, name: currentUser.name, email: currentUser.email }
  const meId = me?.id
  const list = useMemo(
    () => fetched?.shoppingList && withPending(fetched.shoppingList, ops, me),
    // `me` is rebuilt each render; it only matters who it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetched, ops, meId],
  )
  const actions = useMemo(() => (me ? shoppingActions(apollo, me, householdId) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apollo, meId, householdId])
  return { list, actions, loading: loading && !fetched, pending: ops.length }
}
