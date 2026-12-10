import { registerSW } from "virtual:pwa-register"

// Registers the service worker that caches the app's files (vite.config.ts, VitePWA), and keeps
// open pages on the latest deploy. The cached copy is what a normal reload shows, so without this a
// deploy took two reloads to appear, and an installed app left open could stay on an old version
// for days. Imported by main.tsx; does nothing in dev, where the service worker is off.

// How often an open page asks whether there's been a deploy, on top of whenever it comes back
// into view
const CHECK_EVERY_MS = 60 * 60 * 1000
// While a reload is waiting for the page to be free, how often to look again
const RETRY_EVERY_MS = 2_000

const EDITABLE = "input, textarea, select, [contenteditable='true']"

/** Reloading now would lose something: a modal is open, or something's being typed or was typed into a form */
const busy = () => {
  if (document.querySelector("[aria-modal='true']")) return true
  if (document.activeElement?.matches(EDITABLE)) return true
  // Forms on a page of their own (logging in, an invitation): anything typed since it loaded
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("form input, form textarea")]
    .some((field) => !["checkbox", "radio", "hidden", "submit", "button"].includes(field.type) && field.value !== field.defaultValue)
}

let reloadWaiting = false

const reloadIfFree = () => {
  if (reloadWaiting && !busy()) window.location.reload()
}

const checkForUpdate = (registration: ServiceWorkerRegistration) => {
  // Offline, or the browser already checking, it rejects; the next check will do
  if (navigator.onLine) registration.update().catch(() => { })
}

if (typeof window !== "undefined") {
  registerSW({
    immediate: true,
    // A deploy's service worker has taken over (it's autoUpdate), so the page is out of date
    onNeedReload() {
      reloadWaiting = true
      reloadIfFree()
      setInterval(reloadIfFree, RETRY_EVERY_MS)
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => checkForUpdate(registration), CHECK_EVERY_MS)
      // An installed app is mostly resumed, not reopened, so look again each time it's shown
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate(registration)
      })
    },
    // Some browsers refuse (e.g. Opera Mobile, private windows); the app works without it, uncached
    onRegisterError(error) {
      console.warn("Service worker not registered", error)
    },
  })
}
