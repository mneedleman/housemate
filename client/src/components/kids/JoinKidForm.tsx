import { useMutation } from "@apollo/client/react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { useNavigate } from "react-router"
import { toast } from "react-toastify"
import { UseChildLinkDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"

type Values = { code: string }

/** Adds a kid who's already on No Butler in their other home, with the code a parent there made. */
const JoinKidForm = () => {
  const [joinWithCode] = useMutation(UseChildLinkDocument, { refetchQueries: ["children", "households"] })
  const formMethods = useForm<Values>({ defaultValues: { code: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const navigate = useNavigate()

  const onSubmit: SubmitHandler<Values> = ({ code }) =>
    joinWithCode({ variables: { code } })
      .then(({ data }) => {
        const kid = data?.useChildLink
        toast.success(kid ? `${kid.name} added to this household` : "Added")
        close()
        if (kid) navigate(`/kids/${kid.id}`)
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't use that code"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput<Values>
          label="Code"
          description="Their other parent can make one on the kid's page, under Another home."
          placeholder="ABCD-2345"
          fieldName="code"
          errorMessage="Enter the code"
          autoComplete="off"
          maxLength={20}
          required
        />
        <FormActions submitLabel="Add" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

export default JoinKidForm
