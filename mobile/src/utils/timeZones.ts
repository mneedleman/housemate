// Time zones for the Notifications settings picker (as in client/src/utils/timeZones.ts), with names people recognise:
// "Pacific Time (Los Angeles)" rather than "America/Los_Angeles".

export type TimeZoneInfo = {
  id: string
  /** e.g. "Pacific Time (Los Angeles)" */
  label: string
  /** e.g. "GMT-8", as of today */
  offset: string
  /** Lowercased text to match searches against: the name, city, id and offset */
  search: string
}

const zoneName = (id: string, style: "longGeneric" | "shortOffset") => {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: id, timeZoneName: style })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value
  } catch {
    return undefined
  }
}

// "GMT-8" → -480, "GMT+5:30" → 330, "GMT" → 0
const offsetMinutes = (offset: string) => {
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(offset)
  if (!match) return 0
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0)
  return match[1] === "-" ? -minutes : minutes
}

export const describeTimeZone = (id: string): TimeZoneInfo => {
  const city = id.split("/").pop()!.replace(/_/g, " ")
  const name = zoneName(id, "longGeneric")
  const offset = zoneName(id, "shortOffset") ?? ""
  // Some zones only have an offset for a name ("GMT+3"); the city says more then
  const label = name && !name.startsWith("GMT") && name !== city ? `${name} (${city})` : city
  return { id, label, offset, search: `${label} ${id} ${offset}`.toLowerCase() }
}

/**
 * Zones matching every word of the query. Ones whose name matches come before ones that only
 * match their id, so "pacific" finds Pacific Time before the Pacific islands.
 */
export const searchTimeZones = (query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = allTimeZones().filter((zone) => words.every((word) => zone.search.includes(word)))
  const byName = (zone: TimeZoneInfo) => words.every((word) => zone.label.toLowerCase().includes(word))
  return [ ...matches.filter(byName), ...matches.filter((zone) => !byName(zone)) ]
}

let allZones: TimeZoneInfo[] | null = null

// For a JavaScript engine that can't list its time zones (Hermes may not): the common ones
const COMMON_ZONES = [
  "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Phoenix", "America/Denver",
  "America/Chicago", "America/New_York", "America/Halifax", "America/St_Johns", "America/Mexico_City",
  "America/Bogota", "America/Lima", "America/Santiago", "America/Sao_Paulo", "America/Argentina/Buenos_Aires",
  "Atlantic/Reykjavik", "Europe/London", "Europe/Dublin", "Europe/Lisbon", "Europe/Paris", "Europe/Berlin",
  "Europe/Madrid", "Europe/Rome", "Europe/Amsterdam", "Europe/Stockholm", "Europe/Warsaw", "Europe/Athens",
  "Europe/Helsinki", "Europe/Istanbul", "Europe/Moscow", "Africa/Cairo", "Africa/Johannesburg", "Africa/Lagos",
  "Africa/Nairobi", "Asia/Jerusalem", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Kathmandu",
  "Asia/Dhaka", "Asia/Bangkok", "Asia/Jakarta", "Asia/Singapore", "Asia/Manila", "Asia/Hong_Kong",
  "Asia/Shanghai", "Asia/Taipei", "Asia/Seoul", "Asia/Tokyo", "Australia/Perth", "Australia/Adelaide",
  "Australia/Brisbane", "Australia/Sydney", "Pacific/Auckland", "UTC",
]

const zoneIds = () => {
  try {
    if (typeof Intl.supportedValuesOf === "function") return Intl.supportedValuesOf("timeZone")
  } catch {
    // Fall through to the common ones
  }
  return COMMON_ZONES
}

/** Every time zone the phone knows, west to east. Built once, when first needed. */
export const allTimeZones = () => {
  allZones ??= zoneIds()
    .map(describeTimeZone)
    .sort((a, b) => offsetMinutes(a.offset) - offsetMinutes(b.offset) || a.label.localeCompare(b.label))
  return allZones
}
