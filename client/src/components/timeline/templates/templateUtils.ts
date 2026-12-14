import type { TaskTemplatesQuery } from "src/__generated__/types"

export type TaskTemplate = TaskTemplatesQuery["taskTemplates"][number]

/** "Every week", "Every 3 months" */
export const templateRepeatLabel = ({ frequencyValue, frequencyUnit }: Pick<TaskTemplate, "frequencyValue" | "frequencyUnit">) =>
  frequencyValue === 1 ? `Every ${frequencyUnit.replace(/s$/, "")}` : `Every ${frequencyValue} ${frequencyUnit}`

/** Templates grouped by category, in the order the API lists them */
export const byCategory = (templates: readonly TaskTemplate[]) => {
  const groups = new Map<string, TaskTemplate[]>()
  templates.forEach((template) => {
    groups.set(template.category, [...(groups.get(template.category) ?? []), template])
  })
  return [...groups.entries()].map(([category, items]) => ({ category, items }))
}
