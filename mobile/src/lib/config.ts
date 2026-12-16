import Constants from "expo-constants"
import { Platform } from "react-native"

// In development the API runs on the same computer as Expo's dev server (docker-compose: the API
// on port 3000, the web client on 8080). Expo knows that computer's address on the network
// (hostUri, e.g. "192.168.1.20:8081"), which a phone on the same Wi-Fi can reach, as can the
// simulators. Without it: the iOS simulator shares the computer's localhost, and the Android
// emulator reaches it as 10.0.2.2.
const devServerHost = Constants.expoConfig?.hostUri?.split(":")[0]
const devHost = `http://${devServerHost ?? (Platform.OS === "android" ? "10.0.2.2" : "localhost")}`

const trim = (url: string) => url.replace(/\/$/, "")

const apiUrl = process.env.EXPO_PUBLIC_API_URL

export const API_URL = trim(apiUrl ?? `${devHost}:3000`)

/** The web app, for pages the mobile app links out to (terms, privacy). In production it's
 * served from the same origin as the API, so it defaults to EXPO_PUBLIC_API_URL. */
export const WEB_URL = trim(process.env.EXPO_PUBLIC_WEB_URL ?? apiUrl ?? `${devHost}:8080`)
