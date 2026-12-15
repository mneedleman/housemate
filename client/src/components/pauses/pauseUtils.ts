import { useQuery } from "@apollo/client/react"
import { type PauseFragment, PausesDocument } from "src/__generated__/types"
import { daysFromToday, shortDate, toDateInput } from "src/utils/dateUtils"

/** "YYYY-MM-DD" → that day, at local midnight */
export const dayOf = (value: string) => new Date(`${value}T00:00:00`)

export const todayInput = () => toDateInput(new Date())!

export const underway = (pause: Pick<PauseFragment, "startsOn">) => daysFromToday(dayOf(pause.startsOn)) <= 0

/** "Dec 20 – Dec 28", or one day */
export const pauseDates = ({ startsOn, endsOn }: Pick<PauseFragment, "startsOn" | "endsOn">) =>
  startsOn === endsOn ? shortDate(dayOf(startsOn)) : `${shortDate(dayOf(startsOn))} – ${shortDate(dayOf(endsOn))}`

/** Pauses that aren't over, kept current by live updates ("pauses") */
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
