import { useState } from "react"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { CreateTimelineItemDocument, type CreateTimelineItemMutationVariables } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { newRequestId } from "@/utils/requestId"
import { fromDateInput, localTimeZone } from "@/utils/dateUtils"
import FormActions from "../../forms/FormActions"
import { useModal } from "../../modal/modalContext"
import { DEFAULT_SCHEDULE, type ScheduleValue, toScheduleInput } from "../../schedule/schedule"
import { toast } from "../../toast/toast"
import TemplatePicker from "../templates/TemplatePicker"
import { type AssignmentValues, assignmentDefaults, assignmentVariables } from "./assignment"
import ItemFields from "./ItemFields"
import { type StepsValues, stepsDefaults, toChecklist, toPoints } from "./steps"

type FormValues = Omit<CreateTimelineItemMutationVariables, keyof AssignmentValues | "schedule" | "requestId" | "checklist" | "points"> & AssignmentValues & StepsValues & {
  schedule: ScheduleValue | null
}

const CreateItemForm = () => {
  const [createItem] = useMutation(CreateTimelineItemDocument)
  const formMethods = useForm<FormValues>({ defaultValues: { schedule: DEFAULT_SCHEDULE, ...assignmentDefaults(), ...stepsDefaults() } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  // One per form: resubmitting after an error is a retry, not a second task
  const [requestId] = useState(newRequestId)
  // New tasks go into the current household
  const { currentUser } = useAuth()

  const submit = handleSubmit(({ assignment, assigneeIds, assigneeId, rotationUserIds, steps, points, ...data }) =>
    createItem({
      variables: {
        ...data,
        checklist: toChecklist(steps),
        points: data.private ? null : toPoints(points),
        lastCompletedAt: fromDateInput(data.lastCompletedAt),
        nextDueAt: fromDateInput(data.nextDueAt),
        dueTime: data.dueTime || undefined,
        // Null for a one-off
        schedule: toScheduleInput(data.schedule),
        // The due time and set days are in this phone's time zone
        timeZone: localTimeZone(),
        private: !!data.private,
        requestId,
        ...assignmentVariables({ assignment, assigneeIds, assigneeId, rotationUserIds }, !!data.private),
      },
      refetchQueries: ["timelineItems"],
    }).then(() => {
      toast.success("Task added")
      close()
    }).catch((error: Error) => toast.error(error.message || "Couldn't add that task")))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <TemplatePicker />
        <ItemFields householdId={currentUser?.householdId} />
        <FormActions submitLabel="Add task" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default CreateItemForm
