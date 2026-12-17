import { useQuery } from "@apollo/client/react"
import { useState } from "react"
import { useFormContext } from "react-hook-form"
import { Text, View } from "react-native"
import { TaskTemplatesDocument } from "@/__generated__/types"
import { useFieldStyles } from "../../forms/fieldStyles"
import Select from "../../forms/Select"
import { toScheduleValue } from "../../schedule/schedule"
import { byCategory, templateRepeatLabel } from "./templateUtils"

/**
 * "Start from a template" at the top of the new task form: picking one fills in its title,
 * repeat and notes, which can then be changed like anything typed in. Not part of what's sent.
 */
const TemplatePicker = () => {
  const fieldStyles = useFieldStyles()
  const { data } = useQuery(TaskTemplatesDocument)
  const { setValue } = useFormContext()
  const [chosen, setChosen] = useState<string | null>(null)
  const templates = data?.taskTemplates ?? []

  if (!templates.length) return null

  const choose = (templateId: string) => {
    const template = templates.find((t) => t.id === templateId)
    if (!template) return
    setChosen(templateId)
    const options = { shouldDirty: true, shouldValidate: true }
    setValue("title", template.title, options)
    setValue("schedule", toScheduleValue(template.schedule), options)
    setValue("body", template.body ?? "", options)
    setValue("steps", template.checklist.join("\n"), options)
  }

  // The sheet has no option groups, so each is labelled with its category instead
  const options = byCategory(templates).flatMap(({ category, items }) =>
    items.map((template) => ({ value: template.id, label: `${category}: ${template.title} (${templateRepeatLabel(template).toLowerCase()})` })))

  return (
    <View>
      <Text style={fieldStyles.label}>Start from a template</Text>
      <Text style={fieldStyles.description}>Optional. Fills in the title and how often it repeats.</Text>
      <Select value={chosen} options={options} onChange={choose} placeholder="Choose a common task…"
        title="Start from a template" accessibilityLabel="Start from a template" />
    </View>
  )
}

export default TemplatePicker
