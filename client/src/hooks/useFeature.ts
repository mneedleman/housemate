import { useQuery } from "@apollo/client/react"
import { HouseholdsDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/authContext"

/**
 * Whether you have a feature in a household (your current one unless given): its flag is on and, if
 * it's paid for, your plan or the household's includes it. Use the keys in the API's
 * Features::CATALOG. The API says which features are off, so one it no longer lists (released for
 * good) is on, even in an old build. False until it's loaded. The API refuses the feature regardless
 * (FEATURE_UNAVAILABLE); this is for hiding it.
 *
 * Pass householdId for something in a household that may not be your current one, like a task on
 * the timeline: a household on Plus mustn't show a feature in a free one.
 */
const useFeature = (key: string, householdId?: string | null) => {
  const { currentUser } = useAuth()
  const elsewhere = !!householdId && householdId !== currentUser?.householdId
  const { data } = useQuery(HouseholdsDocument, { skip: !currentUser || !elsewhere })
  if (!currentUser) return false
  if (!elsewhere) return !(currentUser.disabledFeatures ?? []).includes(key)

  const household = data?.households?.find((h) => h.id === householdId)
  return !!household && !household.disabledFeatures.includes(key)
}

export default useFeature
