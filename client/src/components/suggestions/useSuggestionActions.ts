import { CombinedGraphQLErrors } from "@apollo/client"
import { useApolloClient } from "@apollo/client/react"
import { useState } from "react"
import { toast } from "react-toastify"
import {
  ApplySuggestionDocument,
  DismissSuggestionDocument,
  SubscribeToPushDocument,
  type SuggestionFragment,
  UndoSuggestionDocument,
  WebPushPublicKeyDocument,
} from "src/__generated__/types"
import { PushUnavailable, subscribeToPush } from "src/utils/push"
import { toastWithUndo } from "src/utils/toastWithUndo"

// A suggestion can change a task, your settings or a household's reminders, and the bell holds a
// note about it until it's answered
const AFTER_ANSWER = ["suggestion", "notifications"]
const AFTER_CHANGE = [...AFTER_ANSWER, "timelineItems", "currentUser", "households"]

const errorMessage = (error: unknown, fallback: string) =>
  CombinedGraphQLErrors.is(error) || error instanceof PushUnavailable ? error.message : fallback

/**
 * Applying, undoing and turning down a suggestion (see SuggestionCard and toastSuggestion). Applying
 * one that turns on push asks this device for permission first, as the settings page does. Each
 * says how it went in a toast; `busy` is true while one is on its way.
 */
const useSuggestionActions = () => {
  const apollo = useApolloClient()
  const [busy, setBusy] = useState(false)

  const turnOnPush = async () => {
    const { data } = await apollo.query({ query: WebPushPublicKeyDocument })
    if (!data?.webPushPublicKey) throw new PushUnavailable("Push notifications aren't set up on this server.")
    await apollo.mutate({ mutation: SubscribeToPushDocument, variables: await subscribeToPush(data.webPushPublicKey) })
  }

  const apply = async ({ id, turnsOnPush, undoable }: SuggestionFragment) => {
    setBusy(true)
    try {
      if (turnsOnPush) await turnOnPush()
      const result = await apollo.mutate({ mutation: ApplySuggestionDocument, variables: { id }, refetchQueries: AFTER_CHANGE })
      const message = result.data?.applySuggestion.appliedMessage ?? "Done"
      if (!undoable) return toast.success(message)
      toastWithUndo(message, () => apollo.mutate({
        mutation: UndoSuggestionDocument,
        variables: { id },
        refetchQueries: AFTER_CHANGE,
      }), {
        undone: "Put back as it was",
        failed: "Couldn't undo that",
      })
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't make that change"))
      // Refused because things changed since: it's been taken back, so show the next one instead
      apollo.refetchQueries({ include: AFTER_ANSWER })
    } finally {
      setBusy(false)
    }
  }

  /** Not now, or (forever) don't suggest this kind of thing again */
  const dismiss = async ({ id }: SuggestionFragment, forever = false) => {
    setBusy(true)
    try {
      await apollo.mutate({ mutation: DismissSuggestionDocument, variables: { id, forever }, refetchQueries: AFTER_ANSWER })
      if (forever) toast.info("We won't suggest that again")
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't update that suggestion"))
    } finally {
      setBusy(false)
    }
  }

  return { apply, dismiss, busy }
}

export default useSuggestionActions
