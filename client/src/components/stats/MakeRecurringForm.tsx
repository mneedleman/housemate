import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { EditTimelineItemDocument } from "src/__generated__/types"
import { localTimeZone } from "src/utils/dateUtils"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import ScheduleField from "../timeline/forms/ScheduleField"
import { DEFAULT_SCHEDULE, hasSetDays, toScheduleInput, type ScheduleValue } from "../timeline/forms/schedule"

type Values = { schedule: ScheduleValue | null }

/** Gives a done one-off a repeat, putting it back on the timeline from when it was done. */
const MakeRecurringForm = ({ id, title }: { id: string, title: string }) => {
  const [editItem] = useMutation(EditTimelineItemDocument, { refetchQueries: ["doneTasks", "timelineItems"] })
  const formMethods = useForm<Values>({ defaultValues: { schedule: DEFAULT_SCHEDULE } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = ({ schedule }) => {
    if (!schedule) {
      toast.error("Pick how often it repeats")
      return
    }
    return editItem({
      variables: {
        id,
        title,
        schedule: toScheduleInput(schedule),
        // Set days are in this device's time zone
        timeZone: hasSetDays(schedule) ? localTimeZone() : undefined,
      },
    })
      .then(() => {
        toast.success(`${title} is back on the timeline`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't make it recurring"))
  }

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <ScheduleField />
        <FormActions submitLabel="Make recurring" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default MakeRecurringForm
