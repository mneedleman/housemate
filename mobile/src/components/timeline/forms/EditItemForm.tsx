import { useMutation, useQuery } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { EditTimelineItemDocument, type EditTimelineItemMutationVariables, TimelineItemDocument, type TimelineItemFragment } from "@/__generated__/types"
import { fromDateInput, localTimeZone, toDateInput } from "@/utils/dateUtils"
import FormActions from "../../forms/FormActions"
import { useModal } from "../../modal/modalContext"
import { hasSetDays, sameSchedule, type ScheduleValue, toScheduleInput, toScheduleValue } from "../../schedule/schedule"
import { toast } from "../../toast/toast"
import { SkeletonList } from "../../ui/Skeleton"
import { type AssignmentValues, assignmentDefaults, assignmentVariables } from "./assignment"
import ItemFields from "./ItemFields"
import { type StepsValues, stepsDefaults, toChecklist, toPoints } from "./steps"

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
    },
  })
  const { handleSubmit, formState: { isSubmitting, dirtyFields } } = formMethods

  const submit = handleSubmit(({ assignment, assigneeIds, assigneeId, rotationUserIds, schedule, steps, points, ...data }) => {
    // Only sent when it's changed: a changed schedule reschedules it. Null makes it a one-off.
    const scheduleChanged = !sameSchedule(schedule, toScheduleValue(item.schedule))
    return editItem({
      variables: {
        ...data,
        id: item.id,
        // Changing the steps clears any ticked off, so they're only sent when they've changed
        checklist: dirtyFields.steps ? toChecklist(steps) : undefined,
        points: dirtyFields.points ? toPoints(points) : undefined,
        // Dates are only sent when edited: the fields hold just the day, so re-sending an
        // untouched date would replace its stored time with midnight. A cleared date is sent as null.
        lastCompletedAt: dirtyFields.lastCompletedAt ? (fromDateInput(data.lastCompletedAt) ?? null) : undefined,
        nextDueAt: dirtyFields.nextDueAt ? (fromDateInput(data.nextDueAt) ?? null) : undefined,
        dueTime: dirtyFields.dueTime ? (data.dueTime || null) : undefined,
        schedule: scheduleChanged ? toScheduleInput(schedule) : undefined,
        // A new time, set days or due date is in this phone's time zone; otherwise the task keeps its own
        timeZone: dirtyFields.dueTime || (scheduleChanged && hasSetDays(schedule)) || dirtyFields.nextDueAt ? localTimeZone() : undefined,
        // Only whoever added it can change who sees it
        private: item.addedByMe ? !!data.private : undefined,
        ...assignmentVariables({ assignment, assigneeIds, assigneeId, rotationUserIds }, item.addedByMe ? !!data.private : item.private),
      },
    }).then(() => {
      toast.success("Task updated")
      close()
    }).catch((error: Error) => toast.error(error.message || "Couldn't save your changes"))
  })

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <ItemFields
          householdId={item.household.id}
          canChangeVisibility={item.addedByMe}
          wasPrivate={item.private}
          assignees={item.assignees}
          rotation={item.rotation}
        />
        <FormActions submitLabel="Save changes" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

const EditItemForm = ({ id }: { id: string }) => {
  const { data } = useQuery(TimelineItemDocument, { variables: { id } })
  if (!data?.timelineItem) return <SkeletonList count={3} />
  return <EditItemFormContent item={data.timelineItem} />
}

export default EditItemForm
