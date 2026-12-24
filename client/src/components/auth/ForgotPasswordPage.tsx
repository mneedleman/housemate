import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { EnvelopeClosedIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { Link } from "react-router"
import { toast } from "react-toastify"
import { RequestPasswordResetDocument, type RequestPasswordResetMutationVariables } from "src/__generated__/types"
import useBotCheck, { botCheckWaitMessage } from "src/hooks/useBotCheck"
import FormInput from "../forms/FormInput"
import Button from "../ui/Button"
import AuthLayout from "./AuthLayout"

/** Asks for a reset link. The answer is the same whether or not the email has an account. */
const ForgotPasswordPage = () => {
  const [requestReset] = useMutation(RequestPasswordResetDocument)
  const formMethods = useForm<RequestPasswordResetMutationVariables>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { enabled: botCheckOn, token: botCheckToken, failed: botCheckFailed, reset: resetBotCheck, attach: attachBotCheck } = useBotCheck("password_reset")

  const onSubmit: SubmitHandler<RequestPasswordResetMutationVariables> = ({ email }) => {
    if (botCheckOn && !botCheckToken) return void toast.info(botCheckWaitMessage(botCheckFailed))

    return requestReset({ variables: { email, botCheckToken } })
      .then(() => setSentTo(email.trim()))
      .catch((error) => {
        resetBotCheck() // its token is used up
        toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't send a reset link")
      })
  }

  return (
    <AuthLayout
      title={sentTo ? "Check your email" : "Reset your password"}
      subtitle={sentTo ? undefined : "We'll email you a link to choose a new one."}
    >
      {sentTo ? (
        <div className="flex flex-col gap-4">
          <p className="text-[15px]">
            If <span className="font-medium">{sentTo}</span> has a No Butler account, a reset link is on its way.
          </p>
          <p className="text-sm text-muted">The link expires in 30 minutes. Not there? Check your spam folder.</p>
        </div>
      ) : (
        <FormProvider {...formMethods}>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormInput
              fieldName="email"
              label="Email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              icon={<EnvelopeClosedIcon />}
              errorMessage="Enter your email"
              required
            />
            {botCheckOn && <div ref={attachBotCheck} className="flex justify-center" />}
            <Button type="submit" size="lg" block loading={isSubmitting} className="mt-2">
              Send reset link
            </Button>
          </form>
        </FormProvider>
      )}
      <p className="mt-6 text-center text-sm text-muted">
        <Link to="/login" className="font-medium text-accent hover:underline">Back to log in</Link>
      </p>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
