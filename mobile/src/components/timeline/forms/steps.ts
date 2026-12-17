/**
 * A task's checklist and points as the form holds them: steps one per line, points as typed.
 * Only sent when they've changed, so editing anything else leaves them (and ticked steps) alone.
 */
export type StepsValues = {
  steps?: string
  points?: string
}

export const stepsDefaults = (item?: { checklist: string[], points?: number | null }): StepsValues => ({
  steps: item?.checklist.join("\n") ?? "",
  points: item?.points ? String(item.points) : "",
})

export const toChecklist = (steps?: string) => (steps ?? "").split("\n").map((step) => step.trim()).filter(Boolean)

export const toPoints = (points?: string) => (points && Number(points) > 0 ? Math.round(Number(points)) : null)
