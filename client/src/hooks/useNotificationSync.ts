import { useMutation } from "@apollo/client/react"
import { useEffect } from "react"
import { SubscribeToPushDocument, UpdateSettingsDocument } from "src/__generated__/types"
import { useAuth } from "src/components/auth/authContext"
import { browserTimeZone, currentPushSubscription } from "src/utils/push"

/**
 * Once signed in: gives the account this device's time zone if it has none yet (reminders go
 * out at the chosen hour there), and re-sends this device's push subscription, if it has one,
 * since browsers occasionally replace them.
 */
const useNotificationSync = () => {
  const { currentUser } = useAuth()
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const [subscribe] = useMutation(SubscribeToPushDocument)
  const userId = currentUser?.id
  const needsTimeZone = !!currentUser && !currentUser.timeZone

  useEffect(() => {
    if (needsTimeZone) updateSettings({ variables: { timeZone: browserTimeZone() } }).catch(() => {})
  }, [needsTimeZone, updateSettings])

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
