import { useApolloClient, useQuery } from "@apollo/client/react"
import { createConsumer } from "@rails/actioncable"
import { useEffect } from "react"
import { toast } from "react-toastify"
import { HouseholdsDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/AuthProvider"

// Same origin as /graphql (Caddy proxies /cable in production)
const CABLE_URL = `${import.meta.env.VITE_API_URL ?? ""}/cable`

// What the server can announce, as the names of the queries to refetch
const LIVE_QUERIES = ["timelineItems", "leftovers", "households"] as const
type LiveQuery = (typeof LIVE_QUERIES)[number]
const isLiveQuery = (value: unknown): value is LiveQuery => LIVE_QUERIES.includes(value as LiveQuery)

// Everything that depends on which households you're in
const MEMBERSHIP_QUERIES = ["households", "currentUser", "timelineItems", "leftovers"]

type UserMessage = { removedFrom?: { id: string, name: string } }

/**
 * Keeps tasks, leftovers and members current while housemates change them: subscribes to each
 * of the user's households and refetches the matching queries (those on screen) when told
 * something changed. Pages that aren't open refetch when they next mount (cache-and-network).
 * Also listens for messages to this user, such as being removed from a household.
 */
const useLiveUpdates = () => {
  const { token } = useAuth()
  const apollo = useApolloClient()
  const { data } = useQuery(HouseholdsDocument, { skip: !token })
  // A string, so the effect only reruns when the set of households actually changes
  const householdIds = (data?.households ?? []).map((h) => h.id).sort().join(",")

  useEffect(() => {
    if (!token || !householdIds) return

    // Sent as a subprotocol: browsers can't set headers on a WebSocket, and URLs end up in logs
    const consumer = createConsumer(CABLE_URL)
    consumer.addSubProtocol(`token.${token}`)

    // Being removed: say so, and refetch so the household drops out of every list. The server
    // has already moved their current household if it was this one. With the household gone
    // from the list, this effect reruns and stops listening to it.
    consumer.subscriptions.create({ channel: "UserChannel" }, {
      received: ({ removedFrom }: UserMessage) => {
        if (!removedFrom) return
        toast.info(`You were removed from ${removedFrom.name}`, { autoClose: 8000 })
        apollo.refetchQueries({ include: MEMBERSHIP_QUERIES })
      },
    })

    for (const householdId of householdIds.split(",")) {
      let connectedBefore = false
      consumer.subscriptions.create({ channel: "HouseholdChannel", household_id: householdId }, {
        received: ({ changed }: { changed?: unknown }) => {
          if (isLiveQuery(changed)) apollo.refetchQueries({ include: [changed] })
        },
        // After a dropped connection (sleep, network change), catch up on anything missed
        connected: () => {
          if (connectedBefore) apollo.refetchQueries({ include: [...LIVE_QUERIES] })
          connectedBefore = true
        },
      })
    }

    return () => consumer.disconnect()
  }, [token, householdIds, apollo])
}

export default useLiveUpdates
