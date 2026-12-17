import { useApolloClient, useQuery } from "@apollo/client/react"
import { useEffect, useState } from "react"
import { AppState } from "react-native"
import { HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { toast } from "@/components/toast/toast"
import { type Cable, createCable } from "@/lib/cable"
import { getToken } from "@/lib/token"

// What the server can announce, as the names of the queries to refetch
const LIVE_QUERIES = ["timelineItems", "leftovers", "households", "pets", "careTrip", "pauses", "shoppingList", "children"] as const
type LiveQuery = (typeof LIVE_QUERIES)[number]
const isLiveQuery = (value: unknown): value is LiveQuery => LIVE_QUERIES.includes(value as LiveQuery)

// Deleting, restoring or purging a task or leftover also changes the recovery bin
const ALSO_REFETCH: Partial<Record<LiveQuery, string[]>> = {
  // A kid's own list and page, and tasks waiting to be checked, are tasks too
  timelineItems: ["recoveryBin", "childTasks", "child", "taskSubmissions"],
  leftovers: ["recoveryBin"],
  // A pet's own page, and the trip, which lists pets by name
  pets: ["pet", "careTrip"],
  // A kid's page; the trip lists kids by name
  children: ["child", "careTrip"],
}
const queriesFor = (changed: LiveQuery) => [changed, ...(ALSO_REFETCH[changed] ?? [])]

// Everything that depends on which households you're in
const MEMBERSHIP_QUERIES = ["households", "currentUser", "timelineItems", "leftovers", "recoveryBin", "pets", "careTrip", "pauses", "shoppingList", "children"]

type UserMessage = { removedFrom?: { id: string, name: string }, changed?: "notifications" }

/**
 * Keeps tasks, leftovers and members current while housemates change them, as on the web:
 * subscribes to each of the user's households and refetches the matching queries (those on
 * screen) when told something changed. Also hears messages to this user: being removed from a
 * household, and changes to their notifications. Reconnects when the app comes back to the front.
 */
const useLiveUpdates = () => {
  const { signedIn } = useAuth()
  const apollo = useApolloClient()
  const [cable, setCable] = useState<Cable | null>(null)
  const { data } = useQuery(HouseholdsDocument, { skip: !signedIn })
  // A string, so the household effect only reruns when the set of households actually changes
  const householdIds = (data?.households ?? []).map((h) => h.id).sort().join(",")

  // One connection while signed in
  useEffect(() => {
    const token = signedIn ? getToken() : null
    if (!token) return
    const connection = createCable(token)
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") connection.reconnectIfStale()
    })
    // Set from the effect so the subscriptions below run against this connection
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCable(connection)
    return () => {
      appState.remove()
      connection.close()
      setCable(null)
    }
  }, [signedIn])

  // Being removed: say so, and refetch so the household drops out of every list
  useEffect(() => {
    if (!cable) return
    let connectedBefore = false
    return cable.subscribe({ channel: "UserChannel" }, {
      received: ({ removedFrom, changed }: UserMessage) => {
        // New suggestions arrive with a note in the bell, so the timeline's suggestion is refreshed too
        if (changed === "notifications") apollo.refetchQueries({ include: ["notifications", "suggestion"] })
        if (!removedFrom) return
        toast.info(`You were removed from ${removedFrom.name}`)
        apollo.refetchQueries({ include: MEMBERSHIP_QUERIES })
      },
      connected: () => {
        if (connectedBefore) apollo.refetchQueries({ include: ["notifications"] })
        connectedBefore = true
      },
    })
  }, [cable, apollo])

  useEffect(() => {
    if (!cable || !householdIds) return
    const unsubscribes = householdIds.split(",").map((householdId) => {
      let connectedBefore = false
      return cable.subscribe({ channel: "HouseholdChannel", household_id: householdId }, {
        received: ({ changed }: { changed?: unknown }) => {
          if (isLiveQuery(changed)) apollo.refetchQueries({ include: queriesFor(changed) })
        },
        // After a dropped connection (the phone slept, the network changed), catch up on anything missed
        connected: () => {
          if (connectedBefore) apollo.refetchQueries({ include: LIVE_QUERIES.flatMap(queriesFor) })
          connectedBefore = true
        },
      })
    })
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
  }, [cable, householdIds, apollo])
}

export default useLiveUpdates
