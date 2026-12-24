import { EnvelopeClosedIcon, LockClosedIcon, PersonIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import type { SignupMutationVariables } from "src/__generated__/types"
import useBotCheck, { botCheckWaitMessage } from "src/hooks/useBotCheck"
import FormInput from "../forms/FormInput"
import TermsAgreement from "./TermsAgreement"
import Button from "../ui/Button"
import { useAuth } from "./authContext"

type Props = {
  toggleSignup: () => void
}
const SignupForm = ({ toggleSignup }: Props) => {
  const formMethods = useForm<SignupMutationVariables>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { signup } = useAuth();
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { enabled: botCheckOn, token: botCheckToken, failed: botCheckFailed, reset: resetBotCheck, attach: attachBotCheck } = useBotCheck("signup")

  const onSubmit: SubmitHandler<SignupMutationVariables> = (data) => {
    if (botCheckOn && !botCheckToken) return void toast.info(botCheckWaitMessage(botCheckFailed))

    return signup({ ...data, botCheckToken }).then((sent) => {
      if (sent) setSentTo(data.email.trim())
      else resetBotCheck() // its token is used up
    })
  }

  if (sentTo) return <CheckYourEmail email={sentTo} onBack={toggleSignup} />

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput
          label="Name"
          fieldName="name"
          autoComplete="name"
          placeholder="Alex Rivera"
          icon={<PersonIcon />}
          errorMessage="Tell us what to call you"
          required
        />
        <FormInput
          label="Email"
          fieldName="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          icon={<EnvelopeClosedIcon />}
          errorMessage="Email is required"
          required
        />
        <FormInput
          label="Password"
          fieldName="password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          icon={<LockClosedIcon />}
          errorMessage="Password is required"
          validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"}
          required
        />
        {botCheckOn && <div ref={attachBotCheck} className="flex justify-center" />}
        <Button type="submit" size="lg" block loading={isSubmitting} className="mt-2">
          Create account
        </Button>
        <TermsAgreement />
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <button type="button" onClick={toggleSignup} className="font-medium text-accent hover:underline">
          Log in
        </button>
      </p>
    </FormProvider>
  )
}

/** Shown after signup. Worded to fit both a new account and an email that already had one. */
const CheckYourEmail = ({ email, onBack }: { email: string, onBack: () => void }) => (
  <div className="flex flex-col gap-4">
    <EnvelopeClosedIcon className="h-8 w-8 text-accent" aria-hidden />
    <p className="text-[15px]">
      Check your inbox at <span className="font-medium">{email}</span>. We've sent a link to confirm your
      email and finish signing up.
    </p>
    <p className="text-sm text-muted">The link expires in 2 days. Not there? Check your spam folder.</p>
    <Button variant="secondary" onClick={onBack} className="mt-2">Back to log in</Button>
  </div>
)

export default SignupForm
