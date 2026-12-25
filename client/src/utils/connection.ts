import { ApolloLink, CombinedGraphQLErrors, ServerError } from "@apollo/client"
import type { ApolloClient } from "@apollo/client"
import { useSyncExternalStore } from "react"
import { tap } from "rxjs"

/*
 * Whether the API can be reached. It goes offline when the browser says so or a request gets no
 * answer, and back online when one does. While offline it checks every RETRY_MS, and on coming
 * back everything on screen is fetched again.
 */

const RETRY_MS = 15_000
const apiBase = import.meta.env.VITE_API_URL ?? ""

let offline = typeof navigator !== "undefined" && navigator.onLine === false
let retry: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()
const reconnectHandlers = new Set<() => void>()

const set = (value: boolean) => {
  if (value === offline) return
  offline = value
  listeners.forEach((listener) => listener())
  clearInterval(retry)
  if (offline) retry = setInterval(check, RETRY_MS)
  else reconnectHandlers.forEach((handler) => handler())
}

export const isOffline = () => offline
export const markOffline = () => set(true)
export const markOnline = () => set(false)

/** Asks the API's health check whether it can be reached */
export const check = () =>
  fetch(`${apiBase}/up`, { cache: "no-store" })
    .then((response) => (response.ok ? markOnline() : markOffline()))
    .catch(markOffline)

/** Runs `handler` each time the connection comes back; returns a function that stops it */
export const onReconnect = (handler: () => void) => {
  reconnectHandlers.add(handler)
  return () => { reconnectHandlers.delete(handler) }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useOffline = () => useSyncExternalStore(subscribe, isOffline)

/** No answer at all, or the server failing (as while a deploy restarts it): not a refusal */
export const isConnectionError = (error: unknown) =>
  !CombinedGraphQLErrors.is(error) && (!ServerError.is(error) || error.statusCode >= 500)

/** Notes, from every request, whether the API answered */
export const connectionLink = new ApolloLink((operation, forward) =>
  forward(operation).pipe(tap({
    next: markOnline,
    error: (error) => { if (isConnectionError(error)) markOffline() },
  })))

/** Follows the browser's online and offline events, and fetches the screen again on reconnecting */
export const watchConnection = (apollo: ApolloClient) => {
  window.addEventListener("offline", markOffline)
  window.addEventListener("online", () => { check() })
  onReconnect(() => { apollo.refetchObservableQueries().catch(() => {}) })
  if (offline) retry = setInterval(check, RETRY_MS)
}
