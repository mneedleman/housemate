import type { TaskTemplatesQuery } from "src/__generated__/types"

export type TaskTemplate = TaskTemplatesQuery["taskTemplates"][number]

/** "A week after it's done", "Every 3 months on the 1st" */
export const templateRepeatLabel = ({ schedule }: Pick<TaskTemplate, "schedule">) => schedule.label

/** Templates grouped by category, in the order the API lists them */
export const byCategory = (templates: readonly TaskTemplate[]) => {
  const groups = new Map<string, TaskTemplate[]>()
  templates.forEach((template) => {
    groups.set(template.category, [...(groups.get(template.category) ?? []), template])
  })
  return [...groups.entries()].map(([category, items]) => ({ category, items }))
}
