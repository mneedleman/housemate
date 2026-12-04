import { useApolloClient } from "@apollo/client/react"
import { useMemo } from "react"
import { RestoreLeftoverDocument, RestoreTimelineItemDocument } from "src/__generated__/types"

// Restoring puts it back in its list; both change what the bin holds
export const RESTORE_REFETCH = ["recoveryBin", "timelineItems", "leftovers"]

/**
 * Takes a task or leftover out of the recovery bin. Runs on the client itself rather than a
 * component's mutation hook, so Undo still works once the deleted item's card has unmounted.
 */
const useRestore = () => {
  const apollo = useApolloClient()

  return useMemo(() => ({
    restoreTask: (id: string) =>
      apollo.mutate({ mutation: RestoreTimelineItemDocument, variables: { id }, refetchQueries: RESTORE_REFETCH }),
    restoreLeftover: (id: string) =>
      apollo.mutate({ mutation: RestoreLeftoverDocument, variables: { id }, refetchQueries: RESTORE_REFETCH }),
  }), [apollo])
}

export default useRestore
