import type { SuggestionFragment } from "@/__generated__/types"
import { toast } from "../toast/toast"
import { SuggestionBody } from "./SuggestionCard"

// Long enough to read and decide; left alone, it's still waiting on the timeline
const SUGGESTION_TOAST_MS = 12000

/**
 * Offers a suggestion that came back with a snooze or skip (a task put off several times in a
 * row), just after the toast that confirms it. Does nothing without one.
 */
export const toastSuggestion = (suggestion: SuggestionFragment | null | undefined) => {
  if (!suggestion) return
  toast.custom(
    `${suggestion.title}. ${suggestion.detail}`,
    (close) => <SuggestionBody suggestion={suggestion} onAnswered={close} />,
    { duration: SUGGESTION_TOAST_MS },
  )
}
