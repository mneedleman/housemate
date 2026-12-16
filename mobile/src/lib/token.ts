import * as SecureStore from "expo-secure-store"

// The bearer token lives in the Keychain (iOS) / Keystore (Android). A copy is kept in memory so
// every request can read it without waiting on secure storage.
const TOKEN_KEY = "housemate-bearer"

let current: string | null = null

export const getToken = () => current

export const loadToken = async () => {
  current = await SecureStore.getItemAsync(TOKEN_KEY)
  return current
}

export const saveToken = async (value: string) => {
  current = value
  await SecureStore.setItemAsync(TOKEN_KEY, value)
}

export const clearToken = async () => {
  current = null
  await SecureStore.deleteItemAsync(TOKEN_KEY)
}
