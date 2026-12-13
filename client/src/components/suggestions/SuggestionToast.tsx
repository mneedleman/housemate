import type { SuggestionFragment } from "src/__generated__/types"
import useMarkSuggestionShown from "./useMarkSuggestionShown"
import useSuggestionActions from "./useSuggestionActions"

type Props = {
  suggestion: SuggestionFragment
  closeToast: () => void
}

/**
 * A suggestion offered on the spot, as a toast: after a task's been snoozed or skipped several
 * times in a row. Left alone, it waits at the top of the timeline (SuggestionCard). See
 * toastSuggestion.
 */
const SuggestionToast = ({ suggestion, closeToast }: Props) => {
  const { apply, dismiss, busy } = useSuggestionActions()
  useMarkSuggestionShown(suggestion.id)
  const answer = (action: Promise<unknown>) => action.finally(closeToast)

  return (
    <div className="w-full">
      <p className="font-medium">{suggestion.title}</p>
      <p className="mt-0.5 text-sm opacity-80">{suggestion.detail}</p>
      <div className="mt-2 flex gap-1">
        <button
          type="button"
          onClick={() => answer(apply(suggestion))}
          disabled={busy}
          className="-ml-2.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
        >
          {suggestion.actionLabel}
        </button>
        <button
          type="button"
          onClick={() => answer(dismiss(suggestion))}
          disabled={busy}
          className="rounded-lg px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-raised disabled:opacity-50"
        >
          Not now
        </button>
      </div>
    </div>
  )
}

export default SuggestionToast
