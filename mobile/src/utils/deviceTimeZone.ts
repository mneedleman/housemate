import { getCalendars } from "expo-localization"

/** This phone's time zone, such as "America/Chicago" */
export const deviceTimeZone = () => {
  try {
    const zone = getCalendars()[0]?.timeZone
    if (zone) return zone
  } catch {
    // Fall back to what the JavaScript engine says
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
