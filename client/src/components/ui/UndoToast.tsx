import { CombinedGraphQLErrors } from "@apollo/client"
import { useState } from "react"
import { toast } from "react-toastify"

export type UndoMessages = {
  /** Shown once it's undone */
  undone: string
  /** Shown if undoing fails without a reason from the server */
  failed: string
}

type Props = UndoMessages & {
  message: string
  onUndo: () => Promise<unknown>
  closeToast: () => void
}

/** A toast's message with an Undo button: see toastWithUndo */
const UndoToast = ({ message, onUndo, undone, failed, closeToast }: Props) => {
  const [undoing, setUndoing] = useState(false)

  const undo = () => {
    if (undoing) return
    setUndoing(true)
    onUndo()
      .then(() => toast.success(undone))
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : failed))
      .finally(closeToast)
  }

  return (
    <div className="flex w-full items-center justify-between gap-3">
      <span className="min-w-0">{message}</span>
      <button
        type="button"
        onClick={undo}
        disabled={undoing}
        className="-my-1 shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
      >
        Undo
      </button>
    </div>
  )
}

export default UndoToast
