import { toast } from "react-toastify"
import type { SuggestionFragment } from "src/__generated__/types"
import SuggestionToast from "src/components/suggestions/SuggestionToast"

// Long enough to read and decide; left alone, it's still waiting on the timeline
const SUGGESTION_TOAST_MS = 12000

/**
 * Offers a suggestion that came back with a snooze or skip (a task put off several times in a
 * row), just after the toast that confirms it. Does nothing without one.
 */
export const toastSuggestion = (suggestion: SuggestionFragment | null | undefined) => {
  if (!suggestion) return
  toast.info(({ closeToast }) => <SuggestionToast suggestion={suggestion} closeToast={closeToast} />, {
    autoClose: SUGGESTION_TOAST_MS,
    icon: false,
  })
}
