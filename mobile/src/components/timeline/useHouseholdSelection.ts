import { useQuery } from "@apollo/client/react"
import { useLocalSearchParams, useRouter } from "expo-router"
import { HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"

export const ALL_HOUSEHOLDS = "all"

type Household = { id: string, name: string }

export type HouseholdSelection = {
  /** Variables for the timelineItems query; undefined while "all" waits for the household list */
  variables?: { householdIds?: string[] }
  /** "all", a household id, or the current household's id (the default) */
  value: string
  households: Household[]
  /** The selected household, when exactly one is selected */
  selected?: Household
  isCurrent: boolean
  setValue: (value: string) => void
}

/**
 * Which households the timeline shows. Kept in the route's params (?household=<id>|all), as the
 * web keeps it in the URL; none means the user's current household.
 */
export const useHouseholdSelection = (): HouseholdSelection => {
  const { household: requested } = useLocalSearchParams<{ household?: string }>()
  const router = useRouter()
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)

  const households = data?.households ?? []
  const currentId = currentUser?.householdId ?? undefined
  // Ignore ids for households the user isn't in (stale links, left a household)
  const value =
    requested === ALL_HOUSEHOLDS || households.some((h) => h.id === requested)
      ? requested!
      : currentId ?? ""

  const setValue = (next: string) => router.setParams({ household: next === currentId ? undefined : next })

  const isAll = value === ALL_HOUSEHOLDS
  const isCurrent = !isAll && value === currentId

  return {
    value,
    households,
    selected: isAll ? undefined : households.find((h) => h.id === value),
    isCurrent,
    setValue,
    // The current household is asked for by id, not left implicit: each household then gets its
    // own cache entry, so switching households can't show the previous one's items
    variables: isAll
      ? (data ? { householdIds: households.map((h) => h.id) } : undefined)
      : value ? { householdIds: [value] } : {},
  }
}
