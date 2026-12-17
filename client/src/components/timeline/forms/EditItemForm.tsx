import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { EditTimelineItemDocument, TimelineItemDocument, type EditTimelineItemMutationVariables, type TimelineItemFragment } from "src/__generated__/types"
import FormActions from "src/components/forms/FormActions"
import { useModal } from "src/components/modal/modalContext"
import { Skeleton } from "src/components/ui/Skeleton"
import { fromDateInput, localTimeZone, toDateInput } from "src/utils/dateUtils"
import { type AssignmentValues, assignmentDefaults, assignmentVariables } from "./assignment"
import ItemFields from "./ItemFields"
import { type StepsValues, stepsDefaults, toChecklist, toPoints } from "./steps"
import { hasSetDays, sameSchedule, toScheduleInput, toScheduleValue, type ScheduleValue } from "./schedule"

type Props = {
  id: string
}

type FormValues = Omit<EditTimelineItemMutationVariables, keyof AssignmentValues | "schedule" | "checklist" | "points"> & AssignmentValues & StepsValues & {
  schedule: ScheduleValue | null
}

const EditItemFormContent = ({ item }: { item: TimelineItemFragment }) => {
  const [editItem] = useMutation(EditTimelineItemDocument)
  const { close } = useModal()

  const formMethods = useForm<FormValues>({
    defaultValues: {
      id: item.id,
      title: item.title,
      body: item.body,
      schedule: toScheduleValue(item.schedule),
      lastCompletedAt: toDateInput(item.lastCompletedAt),
      nextDueAt: toDateInput(item.nextDueAt),
      dueTime: item.dueTime ?? "",
      ...assignmentDefaults(item),
      ...stepsDefaults(item),
      private: item.private,
    }
  })
  const { handleSubmit, formState: { isSubmitting, dirtyFields } } = formMethods

  const onSubmit: SubmitHandler<FormValues> = ({ assignment, assigneeIds, assigneeId, rotationUserIds, schedule, steps, points, ...data }) => {
    // Only sent when it's changed: a changed schedule reschedules it (on set days, to the next of
    // them). Null makes it a one-off.
    const scheduleChanged = !sameSchedule(schedule, toScheduleValue(item.schedule))
    return editItem({
      variables: {
        ...data,
        id: item.id,
        // Changing the steps clears any ticked off, so they're only sent when they've changed
        checklist: dirtyFields.steps ? toChecklist(steps) : undefined,
        points: dirtyFields.points ? toPoints(points) : undefined,
        // Dates are only sent when edited: the inputs hold just the day, so re-sending an
        // untouched date would replace its stored time with midnight. A cleared date is sent
        // as null. Left alone, next due only changes on the server if the frequency changed.
        lastCompletedAt: dirtyFields.lastCompletedAt ? (fromDateInput(data.lastCompletedAt) ?? null) : undefined,
        nextDueAt: dirtyFields.nextDueAt ? (fromDateInput(data.nextDueAt) ?? null) : undefined,
        dueTime: dirtyFields.dueTime ? (data.dueTime || null) : undefined,
        schedule: scheduleChanged ? toScheduleInput(schedule) : undefined,
        // A new time, set days or due date is in this device's time zone; otherwise the task keeps its own
        timeZone: dirtyFields.dueTime || (scheduleChanged && hasSetDays(schedule)) || dirtyFields.nextDueAt ? localTimeZone() : undefined,
        // Only whoever added it can change who sees it
        private: item.addedByMe ? !!data.private : undefined,
        // No one, someone, or taking turns (an empty rotation stops one)
        ...assignmentVariables({ assignment, assigneeIds, assigneeId, rotationUserIds }, item.addedByMe ? !!data.private : item.private),
      },
    }).then(() => {
      toast.success("Task updated")
      close()
    }).catch((error: Error) => toast.error(error.message || "Couldn't save your changes"))
  }

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <ItemFields
          householdId={item.household.id}
          canChangeVisibility={item.addedByMe}
          wasPrivate={item.private}
          assignees={item.assignees}
          rotation={item.rotation}
        />
        <FormActions submitLabel="Save changes" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

const EditItemForm = ({ id }: Props) => {
  const { data } = useQuery(TimelineItemDocument, { variables: { id } })

  if (!data?.timelineItem) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  return <EditItemFormContent item={data.timelineItem} />
}

export default EditItemForm
