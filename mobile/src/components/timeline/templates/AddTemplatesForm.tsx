import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { useController, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { AddTaskTemplatesDocument, TaskTemplatesDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import FieldError from "../../forms/FieldError"
import FormActions from "../../forms/FormActions"
import { useModal } from "../../modal/modalContext"
import { toast } from "../../toast/toast"
import Checkbox from "../../ui/Checkbox"
import { SkeletonList } from "../../ui/Skeleton"
import { byCategory, templateRepeatLabel } from "./templateUtils"

type FormValues = { templateIds: string[] }

/**
 * Pick several common tasks at once, for a household that's starting from an empty timeline.
 * Ones the household already has are shown ticked and can't be added again.
 */
const AddTemplatesForm = () => {
  const styles = useStyles()
  const { data, loading } = useQuery(TaskTemplatesDocument, { fetchPolicy: "cache-and-network" })
  const [addTemplates] = useMutation(AddTaskTemplatesDocument)
  const { close } = useModal()
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<FormValues>({ defaultValues: { templateIds: [] } })
  const { field, fieldState } = useController({
    control,
    name: "templateIds",
    rules: { validate: (ids) => ids.length > 0 || "Choose at least one" },
  })
  const ids = field.value
  const chosen = ids.length

  if (loading && !data) return <SkeletonList count={3} />

  const submit = handleSubmit(({ templateIds }) =>
    addTemplates({ variables: { templateIds }, refetchQueries: ["timelineItems", "taskTemplates"] })
      .then(({ data }) => {
        const added = data?.addTaskTemplates.length ?? 0
        toast.success(added === 1 ? "1 task added" : `${added} tasks added`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't add those tasks")))

  return (
    <View style={styles.form}>
      <Text style={styles.muted}>
        Each repeats on its own schedule, starting from when it&apos;s first done. You can change any of them afterwards.
      </Text>
      {byCategory(data?.taskTemplates ?? []).map(({ category, items }) => (
        <View key={category} style={styles.group}>
          <Text style={styles.category} accessibilityRole="header">{category}</Text>
          {items.map((template) => (
            <Checkbox
              key={template.id}
              checked={template.inHousehold || ids.includes(template.id)}
              disabled={template.inHousehold}
              onChange={(on) => field.onChange(on ? [...ids, template.id] : ids.filter((id) => id !== template.id))}
              label={template.title}
              detail={template.inHousehold ? "Already on your timeline" : templateRepeatLabel(template)}
            />
          ))}
        </View>
      ))}
      <FieldError message={fieldState.error?.message} />
      <FormActions
        submitLabel={chosen === 0 ? "Add tasks" : chosen === 1 ? "Add 1 task" : `Add ${chosen} tasks`}
        submitting={isSubmitting}
        onSubmit={() => submit()}
      />
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 20 },
  group: { gap: 8 },
  category: { ...text.sm, fontWeight: "500", color: colors.ink },
  muted: { ...text.sm, color: colors.muted },
}))

export default AddTemplatesForm
