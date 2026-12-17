import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { ReviewTaskSubmissionDocument } from "@/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import { errorText } from "./kidUtils"

type Values = { note: string }

/** Not done yet: the task stays on the kid's list, with a note saying what's left. */
const SendBackForm = ({ submissionId, kidName, title }: { submissionId: string, kidName: string, title: string }) => {
  const [review] = useMutation(ReviewTaskSubmissionDocument, { refetchQueries: ["taskSubmissions", "households", "childTasks"] })
  const formMethods = useForm<Values>({ defaultValues: { note: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const submit = handleSubmit(({ note }) =>
    review({ variables: { id: submissionId, approve: false, note: note.trim() || null } })
      .then(() => {
        toast.success(`Sent “${title}” back to ${kidName}`)
        close()
      })
      .catch((error) => toast.error(errorText(error, "Couldn't send it back"))))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<Values> name="note" label="What's left to do? (optional)" placeholder="The blanket's still on the floor" multiline maxLength={500} />
        <FormActions submitLabel="Send back" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default SendBackForm
