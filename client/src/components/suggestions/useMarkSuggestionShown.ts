import { useApolloClient } from "@apollo/client/react"
import { useEffect } from "react"
import { MarkSuggestionShownDocument } from "src/__generated__/types"

/**
 * Tells the server a suggestion is on screen (the card or a toast), which is what counts as seen
 * when the suggestions are tuned. Only the first time counts there, so showing it again, or in
 * both places, is harmless. It's only bookkeeping: a failure is ignored, never shown.
 */
const useMarkSuggestionShown = (id: string | undefined) => {
  const apollo = useApolloClient()

  useEffect(() => {
    if (!id) return
    apollo.mutate({ mutation: MarkSuggestionShownDocument, variables: { id } }).catch(() => {})
  }, [apollo, id])
}

export default useMarkSuggestionShown
