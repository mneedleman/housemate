import { useMutation } from "@apollo/client/react"
import { DeleteLeftoverDocument } from "src/__generated__/types"

// Shared by "Delete" and "Eaten": both remove the leftover, they just say so differently
const useDeleteLeftover = (id: string) =>
  useMutation(DeleteLeftoverDocument, {
    variables: { id },
    // Drop it from the cache, so it leaves every list (leftovers page and dashboard) at once
    update: (cache) => {
      cache.evict({ id: cache.identify({ __typename: "Leftover", id }) })
      cache.gc()
    },
  })

export default useDeleteLeftover
