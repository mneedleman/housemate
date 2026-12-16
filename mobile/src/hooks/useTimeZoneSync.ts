import { useMutation } from "@apollo/client/react"
import { useEffect, useState } from "react"
import { AppState } from "react-native"
import { UpdateSettingsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { deviceTimeZone } from "@/utils/deviceTimeZone"

/**
 * Once signed in: keeps the account's time zone (when reminders go out) in step with this phone's,
 * unless they've chosen one by hand, checking again whenever the app comes back to the front (it
 * can stay open across a flight). As the web's useNotificationSync does for browsers.
 */
const useTimeZoneSync = () => {
  const { currentUser } = useAuth()
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const [zone, setZone] = useState(deviceTimeZone)

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setZone(deviceTimeZone())
    })
    return () => subscription.remove()
  }, [])

  // The server applies it only if they haven't chosen one by hand, so another device's choice wins
  const outOfStep = !!currentUser && !currentUser.timeZoneManual && currentUser.timeZone !== zone
  useEffect(() => {
    if (outOfStep) updateSettings({ variables: { deviceTimeZone: zone } }).catch(() => {})
  }, [outOfStep, zone, updateSettings])
}

export default useTimeZoneSync
