import { useApolloClient, useQuery } from "@apollo/client/react"
import { createConsumer } from "@rails/actioncable"
import { useEffect } from "react"
import { toast } from "react-toastify"
import { HouseholdsDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/authContext"

// Same origin as /graphql (Caddy proxies /cable in production)
const CABLE_URL = `${import.meta.env.VITE_API_URL ?? ""}/cable`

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
 * Keeps tasks, leftovers and members current while housemates change them: subscribes to each
 * of the user's households and refetches the matching queries (those on screen) when told
 * something changed. Pages that aren't open refetch when they next mount (cache-and-network).
 * Also listens for messages to this user: being removed from a household, and changes to
 * their notifications (new ones, or reads and deletions on another device).
 */
const useLiveUpdates = () => {
  const { token } = useAuth()
  const apollo = useApolloClient()
  const { data } = useQuery(HouseholdsDocument, { skip: !token })
  // A string, so the effect only reruns when the set of households actually changes
  const householdIds = (data?.households ?? []).map((h) => h.id).sort().join(",")

  useEffect(() => {
    // Someone in no household still has their own messages to hear
    if (!token) return

    // Sent as a subprotocol: browsers can't set headers on a WebSocket, and URLs end up in logs
    const consumer = createConsumer(CABLE_URL)
    consumer.addSubProtocol(`token.${token}`)

    // Being removed: say so, and refetch so the household drops out of every list. The server
    // has already moved their current household if it was this one. With the household gone
    // from the list, this effect reruns and stops listening to it.
    let userConnectedBefore = false
    consumer.subscriptions.create({ channel: "UserChannel" }, {
      received: ({ removedFrom, changed }: UserMessage) => {
        // New suggestions arrive with a note in the bell, so the timeline's suggestion is refreshed too
        if (changed === "notifications") apollo.refetchQueries({ include: ["notifications", "suggestion"] })
        if (!removedFrom) return
        toast.info(`You were removed from ${removedFrom.name}`, { autoClose: 8000 })
        apollo.refetchQueries({ include: MEMBERSHIP_QUERIES })
      },
      connected: () => {
        if (userConnectedBefore) apollo.refetchQueries({ include: ["notifications"] })
        userConnectedBefore = true
      },
    })

    for (const householdId of householdIds ? householdIds.split(",") : []) {
      let connectedBefore = false
      consumer.subscriptions.create({ channel: "HouseholdChannel", household_id: householdId }, {
        received: ({ changed }: { changed?: unknown }) => {
          if (isLiveQuery(changed)) apollo.refetchQueries({ include: queriesFor(changed) })
        },
        // After a dropped connection (sleep, network change), catch up on anything missed
        connected: () => {
          if (connectedBefore) apollo.refetchQueries({ include: LIVE_QUERIES.flatMap(queriesFor) })
          connectedBefore = true
        },
      })
    }

    return () => consumer.disconnect()
  }, [token, householdIds, apollo])
}

export default useLiveUpdates
