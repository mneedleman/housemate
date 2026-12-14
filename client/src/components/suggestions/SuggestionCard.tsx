import { useQuery } from "@apollo/client/react"
import { MagicWandIcon } from "@radix-ui/react-icons"
import { SuggestionDocument } from "src/__generated__/types"
import Button from "../ui/Button"
import Card from "../ui/Card"
import useMarkSuggestionShown from "./useMarkSuggestionShown"
import useSuggestionActions from "./useSuggestionActions"

/**
 * The one suggestion to show now, if there is one, at the top of the timeline: a change that would
 * make a task or a setting fit how you get on. Apply it (with undo), put it off ("Not now"), or
 * stop that kind of suggestion. Only ever yours.
 */
const SuggestionCard = () => {
  // New ones arrive with a note in the bell, which refetches this too (see useLiveUpdates)
  const { data } = useQuery(SuggestionDocument, { fetchPolicy: "cache-and-network" })
  const { apply, dismiss, busy } = useSuggestionActions()
  const suggestion = data?.suggestion
  useMarkSuggestionShown(suggestion?.id)

  if (!suggestion) return null

  return (
    <Card className="animate-fade-in border-accent/30 bg-accent-soft/30 px-5 py-4" role="region" aria-label="Suggestion">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-ink">
          <MagicWandIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-ink">{suggestion.title}</p>
          <p className="mt-1 text-sm text-muted">{suggestion.detail}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => apply(suggestion)} loading={busy}>{suggestion.actionLabel}</Button>
            <Button size="sm" variant="secondary" onClick={() => dismiss(suggestion)} disabled={busy}>Not now</Button>
            <Button size="sm" variant="ghost" className="text-muted" onClick={() => dismiss(suggestion, true)} disabled={busy}>
              Don't suggest this
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

export default SuggestionCard
