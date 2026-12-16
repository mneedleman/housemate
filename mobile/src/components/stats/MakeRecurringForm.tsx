import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { EditTimelineItemDocument } from "@/__generated__/types"
import { localTimeZone } from "@/utils/dateUtils"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import { DEFAULT_SCHEDULE, hasSetDays, type ScheduleValue, toScheduleInput } from "../schedule/schedule"
import ScheduleField from "../schedule/ScheduleField"
import { toast } from "../toast/toast"

type Values = { schedule: ScheduleValue | null }

/** Gives a done one-off a repeat, putting it back on the timeline from when it was done. */
const MakeRecurringForm = ({ id, title }: { id: string, title: string }) => {
  const [editItem] = useMutation(EditTimelineItemDocument, { refetchQueries: ["doneTasks", "timelineItems"] })
  const formMethods = useForm<Values>({ defaultValues: { schedule: DEFAULT_SCHEDULE } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const submit = handleSubmit(({ schedule }) => {
    if (!schedule) {
      toast.error("Pick how often it repeats")
      return
    }
    return editItem({
      variables: {
        id,
        title,
        schedule: toScheduleInput(schedule),
        // Set days are in this phone's time zone
        timeZone: hasSetDays(schedule) ? localTimeZone() : undefined,
      },
    })
      .then(() => {
        toast.success(`${title} is back on the timeline`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't make it recurring"))
  })

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <ScheduleField />
        <FormActions submitLabel="Make recurring" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default MakeRecurringForm
