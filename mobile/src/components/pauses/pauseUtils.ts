import { useQuery } from "@apollo/client/react"
import { PausesDocument } from "@/__generated__/types"
import { toDateInput } from "@/utils/dateUtils"

/** "YYYY-MM-DD" → that day, at local midnight */
export const dayOf = (value: string) => new Date(`${value}T00:00:00`)

export const todayInput = () => toDateInput(new Date())!

/** Pauses that aren't over */
export const usePauses = () => {
  const { data } = useQuery(PausesDocument, { fetchPolicy: "cache-and-network" })
  return data?.pauses ?? []
}

/** Who's away today by their own pause, by user id, with the last day they're away */
export const useAwayToday = () => {
  const today = todayInput()
  return new Map(
    usePauses()
      .filter((pause) => pause.user && pause.startsOn <= today && pause.endsOn >= today)
      .map((pause) => [pause.user!.id, pause.endsOn]),
  )
}
