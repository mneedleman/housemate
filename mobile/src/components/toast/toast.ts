import { CombinedGraphQLErrors } from "@apollo/client"
import type { ReactNode } from "react"

/*
 * Toasts, called from anywhere like react-toastify's `toast` on the web: toast.success("Saved").
 * <Toaster /> (in the root layout) shows them.
 */

export type ToastKind = "success" | "error" | "info"

export type ToastAction = { label: string, onPress: () => Promise<unknown> }

export type ToastItem = {
  id: number
  kind: ToastKind
  message: string
  duration: number
  action?: ToastAction
  /** Replaces any toast with the same key instead of stacking (react-toastify's toastId) */
  key?: string
  /** Its own content in place of the message (react-toastify's render function); `close` dismisses it */
  render?: (close: () => void) => ReactNode
}

type Listener = (toasts: ToastItem[]) => void

// As on the web: autoClose 2500ms, longer when there's an Undo to reach for
const DURATION_MS = 2500
const UNDO_DURATION_MS = 6000
const MAX_SHOWN = 3

let toasts: ToastItem[] = []
let nextId = 1
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((listener) => listener(toasts))

export const subscribe = (listener: Listener) => {
  listeners.add(listener)
  listener(toasts)
  return () => { listeners.delete(listener) }
}

export const dismiss = (id: number) => {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

type ShowOptions = Pick<ToastItem, "key" | "action" | "render"> & { duration?: number }

const show = (kind: ToastKind, message: string, options: ShowOptions = {}) => {
  const item: ToastItem = { id: nextId++, kind, message, duration: options.duration ?? DURATION_MS, ...options }
  // Newest on top
  toasts = [item, ...toasts.filter((t) => !item.key || t.key !== item.key)].slice(0, MAX_SHOWN)
  emit()
  return item.id
}

export type UndoMessages = {
  /** Shown once it's undone */
  undone: string
  /** Shown if undoing fails without a reason from the server */
  failed: string
}

export const toast = {
  success: (message: string, options?: { key?: string }) => show("success", message, options),
  error: (message: string, options?: { key?: string }) => show("error", message, options),
  info: (message: string, options?: { key?: string }) => show("info", message, options),
  /** A toast with its own content; `message` is what screen readers hear */
  custom: (message: string, render: (close: () => void) => ReactNode, options?: { duration?: number }) =>
    show("info", message, { render, ...options }),
  /** A success toast with an Undo button that runs `onUndo`, then says how that went */
  withUndo: (message: string, onUndo: () => Promise<unknown>, { undone, failed }: UndoMessages) =>
    show("success", message, {
      duration: UNDO_DURATION_MS,
      action: {
        label: "Undo",
        onPress: () => onUndo()
          .then(() => toast.success(undone))
          .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : failed)),
      },
    }),
}
