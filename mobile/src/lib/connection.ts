import { ApolloLink, CombinedGraphQLErrors, ServerError } from "@apollo/client"
import type { ApolloClient } from "@apollo/client"
import { AppState } from "react-native"
import { useSyncExternalStore } from "react"
import { tap } from "rxjs"
import { API_URL } from "./config"

/*
 * Whether the API can be reached. It goes offline when a request gets no answer, and back online
 * when one does. While offline it checks every RETRY_MS, and on coming back everything on screen
 * is fetched again.
 */

const RETRY_MS = 15_000

let offline = false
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
  fetch(`${API_URL}/up`, { cache: "no-store" })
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

/** Checks again when the app comes back to the front, and fetches the screen again on reconnecting */
export const watchConnection = (apollo: ApolloClient) => {
  AppState.addEventListener("change", (state) => { if (state === "active" && offline) check() })
  onReconnect(() => { apollo.refetchObservableQueries().catch(() => {}) })
}
