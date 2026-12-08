// Web Push on this device. The service worker that receives it (public/push-sw.js) is only
// registered in production builds, so in dev there's no registration and push stays unavailable.

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window

/** iPhones and iPads only allow push for the app once it's been added to the Home Screen */
export const needsHomeScreenInstall = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches

const registration = async () => (pushSupported() ? await navigator.serviceWorker.getRegistration() : undefined)

export const currentPushSubscription = async () => (await registration())?.pushManager.getSubscription() ?? null

// The VAPID key comes base64url-encoded; the browser wants its bytes
const keyBytes = (base64url: string) => {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

export class PushUnavailable extends Error {}

/** Asks permission if needed and subscribes this device. Returns what the server needs to send to it. */
export const subscribeToPush = async (publicKey: string) => {
  const reg = await registration()
  if (!reg) throw new PushUnavailable("Push notifications aren't available in this browser")
  if ((await Notification.requestPermission()) !== "granted") {
    throw new PushUnavailable("Notifications are blocked. Allow them for this site in your browser's settings.")
  }

  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  const { endpoint, keys } = subscription.toJSON()
  if (!endpoint || !keys?.p256dh || !keys?.auth) throw new PushUnavailable("This browser didn't set up push")
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent: navigator.userAgent }
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
