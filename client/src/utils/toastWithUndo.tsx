import { toast } from "react-toastify"
import UndoToast, { type UndoMessages } from "src/components/ui/UndoToast"

// Longer than the usual toast, so there's time to reach for Undo
const UNDO_TOAST_MS = 6000

/** A success toast with an Undo button that runs `onUndo`, then says how that went. */
export const toastWithUndo = (message: string, onUndo: () => Promise<unknown>, messages: UndoMessages) =>
  toast.success(
    ({ closeToast }) => <UndoToast message={message} onUndo={onUndo} closeToast={closeToast} {...messages} />,
    { autoClose: UNDO_TOAST_MS }
  )
