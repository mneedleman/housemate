import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { ReviewTaskSubmissionDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import TextAreaInput from "../forms/TextAreaInput"
import { useModal } from "../modal/modalContext"

type Values = { note: string }

/** Not done yet: the task stays on the kid's list, with a note saying what's left. */
const SendBackForm = ({ submissionId, kidName, title }: { submissionId: string, kidName: string, title: string }) => {
  const [review] = useMutation(ReviewTaskSubmissionDocument, { refetchQueries: ["taskSubmissions", "households", "childTasks"] })
  const formMethods = useForm<Values>({ defaultValues: { note: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = ({ note }) =>
    review({ variables: { id: submissionId, approve: false, note: note || null } })
      .then(() => {
        toast.success(`Sent “${title}” back to ${kidName}`)
        close()
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't send it back"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <TextAreaInput<Values> label={`What's left to do? (optional)`} placeholder="The blanket's still on the floor" fieldName="note" />
        <FormActions submitLabel="Send back" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default SendBackForm
