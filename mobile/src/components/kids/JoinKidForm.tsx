import { useMutation } from "@apollo/client/react"
import { useRouter } from "expo-router"
import { FormProvider, useForm } from "react-hook-form"
import { View } from "react-native"
import { UseChildLinkDocument } from "@/__generated__/types"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import { errorText } from "./kidUtils"

type Values = { code: string }

/** Adds a kid who's already on No Butler in their other home, with the code a parent there made. */
const JoinKidForm = () => {
  const [joinWithCode] = useMutation(UseChildLinkDocument, { refetchQueries: ["children", "households"] })
  const formMethods = useForm<Values>({ defaultValues: { code: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const router = useRouter()

  const submit = handleSubmit(({ code }) =>
    joinWithCode({ variables: { code } })
      .then(({ data }) => {
        const kid = data?.useChildLink
        toast.success(kid ? `${kid.name} added to this household` : "Added")
        close()
        if (kid) router.navigate(`/kids/${kid.id}`)
      })
      .catch((error) => toast.error(errorText(error, "Couldn't use that code"))))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<Values>
          name="code"
          label="Code"
          description="Their other parent can make one on the kid's page, under Another home."
          placeholder="ABCD-2345"
          errorMessage="Enter the code"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={20}
          required
        />
        <FormActions submitLabel="Add" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

export default JoinKidForm
