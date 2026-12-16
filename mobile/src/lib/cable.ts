import { API_URL } from "./config"

/*
 * A minimal ActionCable client over React Native's WebSocket. The official @rails/actioncable
 * package watches `document` for visibility changes, which React Native doesn't have. The
 * protocol is small: the server says "welcome", pings every 3 seconds, confirms subscriptions,
 * and sends each channel's messages tagged with the subscription's identifier.
 */

const CABLE_URL = `${API_URL.replace(/^http/, "ws")}/cable`
// The server only accepts its own origin or the web app's. React Native's sockets send the API's
// origin by default; it's set here too so that doesn't hang on a platform default.
const ORIGIN = API_URL.match(/^https?:\/\/[^/]+/)?.[0]
// The server pings every 3s; this long without one, the connection is presumed dead
const STALE_MS = 10_000
const MAX_RETRY_MS = 30_000

type Handlers = {
  received?: (message: any) => void
  /** Each time the subscription is confirmed, including after a reconnect */
  connected?: () => void
}

type Subscription = { identifier: string, handlers: Handlers }

export type Cable = {
  subscribe: (params: Record<string, string>, handlers: Handlers) => () => void
  /** Reconnects now if the connection has dropped (say, when the app comes back to the front) */
  reconnectIfStale: () => void
  close: () => void
}

/** Connects as the user the token belongs to; sent as a subprotocol, as the web client does */
export const createCable = (token: string): Cable => {
  const subscriptions = new Map<string, Subscription>()
  let socket: WebSocket | null = null
  let lastSeen = 0
  let retries = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let staleTimer: ReturnType<typeof setInterval> | undefined
  let closed = false

  const send = (command: "subscribe" | "unsubscribe", identifier: string) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ command, identifier }))
  }

  const scheduleReconnect = () => {
    if (closed || retryTimer) return
    const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** retries)
    retries += 1
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      connect()
    }, delay)
  }

  const connect = () => {
    if (closed) return
    socket?.close()
    // React Native's WebSocket takes headers as a third argument; the DOM's typings don't know it
    const ws = new (WebSocket as unknown as new (url: string, protocols: string[], options: { headers: Record<string, string> }) => WebSocket)(
      CABLE_URL, ["actioncable-v1-json", `token.${token}`], { headers: ORIGIN ? { origin: ORIGIN } : {} },
    )
    socket = ws
    lastSeen = Date.now()

    ws.onmessage = (event) => {
      lastSeen = Date.now()
      let data: { type?: string, identifier?: string, message?: unknown, reconnect?: boolean }
      try {
        data = JSON.parse(String(event.data))
      } catch {
        return
      }
      switch (data.type) {
        case "welcome":
          retries = 0
          subscriptions.forEach(({ identifier }) => send("subscribe", identifier))
          return
        case "ping":
          return
        case "confirm_subscription":
          subscriptions.get(data.identifier ?? "")?.handlers.connected?.()
          return
        case "reject_subscription":
          subscriptions.delete(data.identifier ?? "")
          return
        case "disconnect":
          // An unauthorized token won't get better by retrying
          if (data.reconnect === false) closed = true
          ws.close()
          return
        default:
          if (data.identifier && data.message !== undefined) subscriptions.get(data.identifier)?.handlers.received?.(data.message)
      }
    }
    ws.onclose = () => {
      if (socket === ws) socket = null
      scheduleReconnect()
    }
    ws.onerror = () => ws.close()
  }

  connect()
  staleTimer = setInterval(() => {
    if (socket && Date.now() - lastSeen > STALE_MS) socket.close()
  }, STALE_MS)

  return {
    subscribe: (params, handlers) => {
      const identifier = JSON.stringify(params)
      subscriptions.set(identifier, { identifier, handlers })
      send("subscribe", identifier)
      return () => {
        subscriptions.delete(identifier)
        send("unsubscribe", identifier)
      }
    },
    reconnectIfStale: () => {
      if (closed) return
      if (!socket || socket.readyState !== WebSocket.OPEN || Date.now() - lastSeen > STALE_MS) {
        clearTimeout(retryTimer)
        retryTimer = undefined
        retries = 0
        connect()
      }
    },
    close: () => {
      closed = true
      clearTimeout(retryTimer)
      clearInterval(staleTimer)
      socket?.close()
      socket = null
    },
  }
}
