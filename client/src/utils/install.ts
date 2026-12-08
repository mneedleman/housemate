import { useSyncExternalStore } from "react"

// Adding the app to the Home Screen. Chrome on Android can install it in one tap with the
// beforeinstallprompt event; Safari on iPhone and iPad has no such event, so people are shown the steps.

/** Already opened from the Home Screen (or installed on a computer), so there's nothing to add */
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  // Safari's own flag for Home Screen apps
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export type Platform = "ios" | "android" | "other"

export const platform = (): Platform => {
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac, but Macs don't have touch screens
  if (/iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)) return "ios"
  if (/Android/.test(ua)) return "android"
  return "other"
}

type InstallPromptEvent = Event & { prompt: () => Promise<void>, userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

// Chrome fires it once, soon after the page loads, so it's caught here (imported by main.tsx)
// rather than by whichever component happens to be on screen then
let installPrompt: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keeps Chrome's own mini-infobar away; the help sheet offers the install instead
    event.preventDefault()
    installPrompt = event as InstallPromptEvent
    notify()
  })
  window.addEventListener("appinstalled", () => {
    installPrompt = null
    notify()
  })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Chrome's one-tap install, when the browser offers it; null otherwise. Resolves true if it was installed. */
export const useInstallPrompt = () => {
  const prompt = useSyncExternalStore(subscribe, () => installPrompt, () => null)
  if (!prompt) return null
  return async () => {
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    // Each event can only be used once
    installPrompt = null
    notify()
    return outcome === "accepted"
  }
}

// Hiding the header's help button, for people who've added it already or don't want to. Kept per
// device, like the Home Screen icon itself.
const HIDE_HELP_KEY = "housemate-hide-install-help"
const helpListeners = new Set<() => void>()

const readHelpHidden = () => {
  try {
    return localStorage.getItem(HIDE_HELP_KEY) === "1"
  } catch {
    return false
  }
}

export const setInstallHelpHidden = (hidden: boolean) => {
  try {
    if (hidden) localStorage.setItem(HIDE_HELP_KEY, "1")
    else localStorage.removeItem(HIDE_HELP_KEY)
  } catch {
    // Storage blocked (private browsing): it just stays as it is
  }
  helpListeners.forEach((listener) => listener())
}

const subscribeHelp = (listener: () => void) => {
  helpListeners.add(listener)
  return () => helpListeners.delete(listener)
}

export const useInstallHelpHidden = () => useSyncExternalStore(subscribeHelp, readHelpHidden, () => false)

/** Whether this device could still use the steps: a phone or tablet, not already opened from the Home Screen */
export const canAddToHomeScreen = () => platform() !== "other" && !isStandalone()
