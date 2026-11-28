import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { LockClosedIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm } from "react-hook-form"
import { Link, useNavigate, useParams } from "react-router"
import { toast } from "react-toastify"
import { ResetPasswordDocument } from "src/__generated__/types"
import FormInput from "../forms/FormInput"
import Button from "../ui/Button"
import AuthLayout from "./AuthLayout"
import { useAuth } from "./AuthProvider"

type FormValues = { newPassword: string, confirmPassword: string }

/** Where the emailed reset link lands. Resetting signs out every other session and signs in here. */
const ResetPasswordPage = () => {
  const { token = "" } = useParams()
  const [resetPassword] = useMutation(ResetPasswordDocument)
  const { startSession } = useAuth()
  const navigate = useNavigate()
  const formMethods = useForm<FormValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const onSubmit: SubmitHandler<FormValues> = ({ newPassword }) =>
    resetPassword({ variables: { token, newPassword } })
      .then((res) => {
        const value = res.data?.resetPassword?.token
        if (!value) throw new Error("No token")
        startSession(value)
        toast.success("Password changed. You're signed in.")
        navigate("/dashboard", { replace: true })
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't reset your password"))

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out everywhere else.">
      <FormProvider {...formMethods}>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <FormInput<FormValues>
            label="New password"
            fieldName="newPassword"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            icon={<LockClosedIcon />}
            errorMessage="Enter a new password"
            validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"}
            required
          />
          <FormInput<FormValues>
            label="Confirm new password"
            fieldName="confirmPassword"
            type="password"
            autoComplete="new-password"
            icon={<LockClosedIcon />}
            errorMessage="Enter the new password again"
            validate={(value, { newPassword }) => value === newPassword || "Passwords don't match"}
            required
          />
          <Button type="submit" size="lg" block loading={isSubmitting} className="mt-2">
            Set password and sign in
          </Button>
        </form>
      </FormProvider>
      <p className="mt-6 text-center text-sm text-muted">
        Link expired? <Link to="/forgot-password" className="font-medium text-accent hover:underline">Get a new one</Link>
      </p>
    </AuthLayout>
  )
}

export default ResetPasswordPage
