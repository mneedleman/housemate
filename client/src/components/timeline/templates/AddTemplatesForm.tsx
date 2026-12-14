import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { CheckIcon } from "@radix-ui/react-icons"
import { type FieldError, type SubmitHandler, useForm, useWatch } from "react-hook-form"
import { toast } from "react-toastify"
import { AddTaskTemplatesDocument, TaskTemplatesDocument } from "src/__generated__/types"
import Error from "src/components/forms/Error"
import FormActions from "src/components/forms/FormActions"
import { useModal } from "src/components/modal/modalContext"
import { SkeletonList } from "src/components/ui/Skeleton"
import { cn } from "src/utils/cn"
import { byCategory, templateRepeatLabel } from "./templateUtils"

type FormValues = { templateIds: string[] }

/**
 * Pick several common tasks at once, for a household that's starting from an empty timeline.
 * Ones the household already has are shown ticked and can't be added again.
 */
const AddTemplatesForm = () => {
  const { data, loading } = useQuery(TaskTemplatesDocument, { fetchPolicy: "cache-and-network" })
  const [addTemplates] = useMutation(AddTaskTemplatesDocument)
  const { close } = useModal()
  const { register, handleSubmit, control, formState: { isSubmitting, errors } } =
    useForm<FormValues>({ defaultValues: { templateIds: [] } })
  const chosen = useWatch({ control, name: "templateIds" })?.length ?? 0

  if (loading && !data) return <SkeletonList count={3} />

  const onSubmit: SubmitHandler<FormValues> = ({ templateIds }) =>
    addTemplates({
      variables: { templateIds },
      refetchQueries: ["timelineItems", "taskTemplates"],
    }).then(({ data }) => {
      const added = data?.addTaskTemplates.length ?? 0
      toast.success(added === 1 ? "1 task added" : `${added} tasks added`)
      close()
    }).catch((error) =>
      toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't add those tasks")
    )

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
      <p className="text-sm text-muted">
        Each repeats on its own schedule, starting from when it's first done. You can change any of
        them afterwards.
      </p>
      {byCategory(data?.taskTemplates ?? []).map(({ category, items }) => (
        <fieldset key={category}>
          <legend className="mb-2 text-sm font-medium text-ink">{category}</legend>
          <div className="flex flex-col gap-2">
            {items.map((template) => (
              <label key={template.id} className={cn("group", template.inHousehold ? "cursor-not-allowed" : "cursor-pointer")}>
                <input
                  type="checkbox"
                  value={template.id}
                  disabled={template.inHousehold}
                  defaultChecked={template.inHousehold}
                  {...(template.inHousehold ? {} : register("templateIds", {
                    validate: (ids) => ids.length > 0 || "Choose at least one",
                  }))}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 transition-colors",
                    "peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-4 peer-focus-visible:ring-accent/15",
                    "peer-disabled:opacity-60",
                  )}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line text-transparent group-has-checked:border-accent group-has-checked:bg-accent group-has-checked:text-accent-ink [&>svg]:h-4 [&>svg]:w-4">
                    <CheckIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{template.title}</span>
                    <span className="block text-xs text-muted">
                      {template.inHousehold ? "Already on your timeline" : templateRepeatLabel(template)}
                    </span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Error errorField={errors.templateIds as FieldError | undefined} />
      <FormActions
        submitLabel={chosen === 0 ? "Add tasks" : chosen === 1 ? "Add 1 task" : `Add ${chosen} tasks`}
        submitting={isSubmitting}
      />
    </form>
  )
}

export default AddTemplatesForm
