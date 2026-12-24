import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Cloudflare Turnstile's site key. Without one there's no bot check (development), and the API
 * doesn't ask for one unless it has the matching secret key (BotCheck in the API).
 */
export const BOT_CHECK_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined

type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window { turnstile?: Turnstile }
}

// Loaded once, when the first form that needs it opens. The site's CSP allows this host
// (script-src and frame-src in deploy/Caddyfile).
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
let loading: Promise<Turnstile> | null = null

const loadTurnstile = () => {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile)
    const script = document.createElement("script")
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile didn't load")))
    script.onerror = () => {
      loading = null // let the next form try again
      reject(new Error("Turnstile didn't load"))
    }
    document.head.appendChild(script)
  })
  return loading
}

/** The forms' action names; the API only accepts a token given for the form it's sent from (BotCheck::ACTIONS) */
export const BOT_CHECK_ACTIONS = ["signup", "password_reset"] as const
export type BotCheckAction = (typeof BOT_CHECK_ACTIONS)[number]

/**
 * Cloudflare Turnstile, for forms that send email to an address anyone can type (signup, password
 * reset): put a <div ref={attach} /> in the form and send `token` as botCheckToken. Most
 * people never see it ("interaction-only"); the few it's unsure of get a checkbox there. A token
 * works once, for 5 minutes, so call `reset` after any submission that didn't go through.
 */
const useBotCheck = (action: BotCheckAction, { appearance = "interaction-only" }: { appearance?: "always" | "interaction-only" } = {}) => {
  // A callback ref: the widget is put in the element when it appears, and taken out when it goes
  const [container, attach] = useState<HTMLDivElement | null>(null)
  const widget = useRef<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!BOT_CHECK_SITE_KEY || !container) return
    let cancelled = false
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return
        widget.current = turnstile.render(container, {
          sitekey: BOT_CHECK_SITE_KEY,
          action,
          appearance,
          // The forms send the token themselves; no hidden input
          "response-field": false,
          callback: (value: string) => {
            setToken(value)
            setFailed(false)
          },
          // It fetches a new one on its own (refresh-expired: auto)
          "expired-callback": () => setToken(null),
          "error-callback": () => {
            setToken(null)
            setFailed(true)
          },
        })
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [container, action, appearance])

  const reset = useCallback(() => {
    setToken(null)
    if (widget.current) window.turnstile?.reset(widget.current)
  }, [])

  return { enabled: !!BOT_CHECK_SITE_KEY, token, failed, reset, attach }
}

/** What to tell someone who submits before the check is done, or when it couldn't run */
export const botCheckWaitMessage = (failed: boolean) =>
  failed
    ? "We couldn't check that you're not a robot. Reload the page and try again."
    : "One moment: checking that you're not a robot."

export default useBotCheck
