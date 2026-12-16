import type { ApolloClient } from "@apollo/client"
import Constants from "expo-constants"
import * as Device from "expo-device"
import * as Notifications from "expo-notifications"
import { AndroidImportance } from "expo-notifications"
import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"
import { RegisterNativePushTokenDocument, UnregisterNativePushTokenDocument } from "@/__generated__/types"

/** Push can't be turned on here, with a message saying why */
export class PushUnavailable extends Error {}

// The Expo push token this phone registered with the API, so logging out can unregister it
const PUSH_TOKEN_KEY = "housemate-push-token"

// Notifications arriving while the app is open still show as a banner, as on the web
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

/** The EAS project the app is built under, which Expo's push service needs */
const projectId = () =>
  (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId

/** The Expo push token registered from this phone, if push is on here */
export const registeredPushToken = () => SecureStore.getItemAsync(PUSH_TOKEN_KEY)

/** Asks for permission (once), and gets this phone's Expo push token */
const getPushToken = async () => {
  if (!Device.isDevice) throw new PushUnavailable("Push notifications only work on a real phone, not a simulator.")
  if (!projectId()) {
    throw new PushUnavailable("Push notifications aren't set up for this build of the app yet.")
  }
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Reminders",
      importance: AndroidImportance.DEFAULT,
    })
  }
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync()
  if (!granted) {
    if (!canAskAgain) throw new PushUnavailable("Notifications are off for No Butler. Turn them on in Settings, then try again.")
    const asked = await Notifications.requestPermissionsAsync()
    if (!asked.granted) throw new PushUnavailable("Notifications weren't allowed. You can turn them on in Settings.")
  }
  return (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data
}

/** Sends this account's notifications to this phone too */
export const turnOnPush = async (apollo: ApolloClient) => {
  const token = await getPushToken()
  await apollo.mutate({
    mutation: RegisterNativePushTokenDocument,
    variables: { token, platform: Platform.OS },
    // currentUser says whether push is on anywhere, which decides if the timeline offers it
    refetchQueries: ["currentUser"],
  })
  await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token)
}

/** Stops notifications to this phone. On logging out, so the next person here doesn't get yours. */
export const turnOffPush = async (apollo: ApolloClient, { refetch = true } = {}) => {
  const token = await registeredPushToken()
  if (!token) return
  await apollo.mutate({
    mutation: UnregisterNativePushTokenDocument,
    variables: { token },
    refetchQueries: refetch ? ["currentUser"] : undefined,
  })
  await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY)
}

/**
 * The app path a notification opens (its payload's url, as for the web's service worker). The
 * web's dashboard is the app's index, so "/dashboard" is "/".
 */
export const notificationPath = (response: Notifications.NotificationResponse | null | undefined) => {
  const url = response?.notification.request.content.data?.url
  if (typeof url !== "string" || !url.startsWith("/")) return null
  return url === "/dashboard" ? "/" : url
}
