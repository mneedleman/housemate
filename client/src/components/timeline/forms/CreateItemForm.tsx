import { useState } from "react"
import { useMutation } from "@apollo/client/react"
import { FormProvider, SubmitHandler, useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { CreateTimelineItemDocument, CreateTimelineItemMutationVariables } from "src/__generated__/types";
import FormActions from "src/components/forms/FormActions";
import { useAuth } from "src/components/auth/authContext";
import { useModal } from "src/components/modal/modalContext";
import { newRequestId } from "src/utils/requestId";
import { fromDateInput, localTimeZone } from "src/utils/dateUtils";
import { type AssignmentValues, assignmentDefaults, assignmentVariables } from "./assignment";
import ItemFields from "./ItemFields";
import { DEFAULT_SCHEDULE, toScheduleInput, type ScheduleValue } from "./schedule";
import TemplatePicker from "../templates/TemplatePicker";
import { type StepsValues, stepsDefaults, toChecklist, toPoints } from "./steps";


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

  const onSubmit: SubmitHandler<FormValues> = ({ assignment, assigneeIds, assigneeId, rotationUserIds, steps, points, ...data }) =>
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
        // The due time and set days are in this device's time zone
        timeZone: localTimeZone(),
        private: !!data.private,
        requestId,
        ...assignmentVariables({ assignment, assigneeIds, assigneeId, rotationUserIds }, !!data.private),
      },
      refetchQueries: ["timelineItems"],
    }).then(() => {
      toast.success("Task added")
      close()
    }).catch((error: Error) => toast.error(error.message || "Couldn't add that task"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <TemplatePicker />
        <ItemFields householdId={currentUser?.householdId} />
        <FormActions submitLabel="Add task" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default CreateItemForm;
