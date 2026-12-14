import { toast } from "react-toastify"

// Phones and tablets: their share sheet is the quickest way into a text or an email
const prefersShareSheet = () =>
  typeof navigator.share === "function" && window.matchMedia?.("(pointer: coarse)").matches

/**
 * Hands text to someone outside the app: the share sheet on touch devices, the clipboard
 * elsewhere (or if sharing isn't possible). Says so when it's copied.
 */
export const shareText = async ({ title, text, copied = "Copied" }: { title: string, text: string, copied?: string }) => {
  if (prefersShareSheet()) {
    try {
      await navigator.share({ title, text })
      return
    } catch (error) {
      // Closed the share sheet: nothing to do
      if (error instanceof DOMException && error.name === "AbortError") return
    }
  }

  try {
    await navigator.clipboard.writeText(text)
    toast.success(copied)
  } catch {
    toast.error("Couldn't copy that")
  }
}
