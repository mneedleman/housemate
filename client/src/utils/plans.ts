import { CombinedGraphQLErrors } from "@apollo/client"
import { toast } from "react-toastify"

// The API refuses what the plan doesn't include with extensions.code PLAN_LIMIT (e.g. the free
// plan's one household) or FEATURE_UNAVAILABLE (a paid or unreleased feature; see useFeature)
const PLAN_CODES = ["PLAN_LIMIT", "FEATURE_UNAVAILABLE"]

export const isPlanRefusal = (error: unknown) =>
  CombinedGraphQLErrors.is(error) && error.errors.some((e) => PLAN_CODES.includes(String(e.extensions?.code)))

/** Shows a mutation's error. A plan refusal explains what it'd take, so it stays up until dismissed. */
export const toastError = (error: unknown, fallback: string) => {
  const message = CombinedGraphQLErrors.is(error) ? error.message : fallback
  if (isPlanRefusal(error)) toast.error(message, { autoClose: false, closeButton: true })
  else toast.error(message)
}
