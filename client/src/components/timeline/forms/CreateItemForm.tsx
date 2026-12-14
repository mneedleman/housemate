import { useMutation } from "@apollo/client/react"
import { FormProvider, SubmitHandler, useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { CreateTimelineItemDocument, CreateTimelineItemMutationVariables } from "src/__generated__/types";
import FormActions from "src/components/forms/FormActions";
import { useAuth } from "src/components/auth/authContext";
import { useModal } from "src/components/modal/modalContext";
import { fromDateInput, localTimeZone } from "src/utils/dateUtils";
import { type AssignmentValues, assignmentDefaults, assignmentVariables } from "./assignment";
import ItemFields from "./ItemFields";
import TemplatePicker from "../templates/TemplatePicker";


type FormValues = Omit<CreateTimelineItemMutationVariables, keyof AssignmentValues> & AssignmentValues

const CreateItemForm = () => {
  const [createItem] = useMutation(CreateTimelineItemDocument)
  const formMethods = useForm<FormValues>({ defaultValues: assignmentDefaults() })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  // New tasks go into the current household
  const { currentUser } = useAuth()

  const onSubmit: SubmitHandler<FormValues> = ({ assignment, assigneeIds, assigneeId, rotationUserIds, ...data }) =>
    createItem({
      variables: {
        ...data,
        lastCompletedAt: fromDateInput(data.lastCompletedAt),
        nextDueAt: fromDateInput(data.nextDueAt),
        dueTime: data.dueTime || undefined,
        // Chosen days are only for weekly tasks
        repeatDays: data.frequencyUnit?.startsWith("week") && Array.isArray(data.repeatDays) && data.repeatDays.length ? data.repeatDays : undefined,
        // The due time and days are in this device's time zone
        timeZone: localTimeZone(),
        private: !!data.private,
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
