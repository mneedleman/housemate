import { Platform } from "react-native"

// The dev API (docker-compose) listens on the host's 127.0.0.1:3000. The iOS simulator shares the
// host's localhost; the Android emulator reaches it as 10.0.2.2. A physical device needs
// EXPO_PUBLIC_API_URL pointing at an address it can reach (and, for docker, the api port published
// beyond 127.0.0.1).
const devDefault = Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000"

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? devDefault).replace(/\/$/, "")
