import { useMutation } from "@apollo/client/react"
import { useEffect, useState } from "react"
import { SubscribeToPushDocument, UpdateSettingsDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/authContext"
import { browserTimeZone, currentPushSubscription } from "src/utils/push"

/**
 * Once signed in: keeps the account's time zone (when reminders go out) in step with this
 * device's, unless they've chosen one by hand, checking again whenever the app comes back to
 * the front (an installed app can stay open across a flight). Also re-sends this device's push
 * subscription, if it has one, since browsers occasionally replace them.
 */
const useNotificationSync = () => {
  const { currentUser } = useAuth()
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const [subscribe] = useMutation(SubscribeToPushDocument)
  const userId = currentUser?.id
  const [deviceZone, setDeviceZone] = useState(browserTimeZone)

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && setDeviceZone(browserTimeZone())
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])

  // The server applies it only if they haven't chosen one by hand, so another device's choice wins
  const outOfStep = !!currentUser && !currentUser.timeZoneManual && currentUser.timeZone !== deviceZone
  useEffect(() => {
    if (outOfStep) updateSettings({ variables: { deviceTimeZone: deviceZone } }).catch(() => {})
  }, [outOfStep, deviceZone, updateSettings])

  useEffect(() => {
    if (!userId || typeof Notification === "undefined" || Notification.permission !== "granted") return
    currentPushSubscription()
      .then((subscription) => {
        const { endpoint, keys } = subscription?.toJSON() ?? {}
        if (!endpoint || !keys?.p256dh || !keys?.auth) return
        return subscribe({ variables: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent: navigator.userAgent } })
      })
      .catch(() => {})
  }, [userId, subscribe])
}

export default useNotificationSync
