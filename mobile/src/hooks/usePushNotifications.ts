import { useApolloClient } from "@apollo/client/react"
import * as Notifications from "expo-notifications"
import { useRouter } from "expo-router"
import { useEffect, useRef } from "react"
import { useAuth } from "@/auth/authContext"
import { notificationPath, registeredPushToken, turnOnPush } from "@/lib/push"

/**
 * Once signed in: opens the page a tapped notification points to, as the web's service worker
 * does, and re-registers this phone's push token if push is on here (it can change after an app
 * update or a restore from backup), as the web re-sends its push subscription.
 */
const usePushNotifications = () => {
  const router = useRouter()
  const apollo = useApolloClient()
  const { currentUser } = useAuth()
  const userId = currentUser?.id
  const response = Notifications.useLastNotificationResponse()
  const handled = useRef<string | null>(null)

  useEffect(() => {
    const path = notificationPath(response)
    const id = response?.notification.request.identifier ?? null
    if (!path || !id || handled.current === id) return
    handled.current = id
    router.navigate(path as never)
  }, [response, router])

  useEffect(() => {
    if (!userId) return
    Promise.all([registeredPushToken(), Notifications.getPermissionsAsync()])
      .then(([token, { granted }]) => (token && granted ? turnOnPush(apollo) : undefined))
      .catch(() => {})
  }, [userId, apollo])
}

export default usePushNotifications
