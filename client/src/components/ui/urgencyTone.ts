import type { Urgency } from "src/utils/dateUtils"
import type { Tone } from "./Badge"

/** The badge tone for how soon something's due */
export const urgencyTone: Record<Urgency, Tone> = {
  overdue: "danger",
  soon: "warn",
  later: "neutral",
}
