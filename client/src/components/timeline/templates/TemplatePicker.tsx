import { useQuery } from "@apollo/client/react"
import { ChevronDownIcon } from "@radix-ui/react-icons"
import { useId } from "react"
import { useFormContext } from "react-hook-form"
import { TaskTemplatesDocument } from "src/__generated__/types"
import { descriptionClass, fieldClass, labelClass } from "src/components/forms/fieldStyles"
import { cn } from "src/utils/cn"
import { byCategory, templateRepeatLabel } from "./templateUtils"

/**
 * "Start from a template" at the top of the new task form: picking one fills in its title,
 * repeat and notes, which can then be changed like anything typed in. Not part of what's sent.
 */
const TemplatePicker = () => {
  const id = useId()
  const { data } = useQuery(TaskTemplatesDocument)
  const { setValue } = useFormContext()
  const templates = data?.taskTemplates ?? []

  if (!templates.length) return null

  const choose = (templateId: string) => {
    const template = templates.find((t) => t.id === templateId)
    if (!template) return

    const options = { shouldDirty: true, shouldValidate: true }
    setValue("title", template.title, options)
    setValue("frequencyValue", template.frequencyValue, options)
    setValue("frequencyUnit", template.frequencyUnit, options)
    // Days of the week belong to whatever was there before
    setValue("repeatDays", [], options)
    setValue("body", template.body ?? "", options)
  }

  return (
    <div>
      <label htmlFor={id} className={labelClass}>Start from a template</label>
      <span className={descriptionClass}>Optional. Fills in the title and how often it repeats.</span>
      <div className="relative">
        <select
          id={id}
          defaultValue=""
          onChange={(event) => choose(event.target.value)}
          className={cn(fieldClass, "appearance-none pr-10")}
        >
          <option value="">Choose a common task…</option>
          {byCategory(templates).map(({ category, items }) => (
            <optgroup key={category} label={category}>
              {items.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.title} ({templateRepeatLabel(template).toLowerCase()})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      </div>
    </div>
  )
}

export default TemplatePicker
