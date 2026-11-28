import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { CrossCircledIcon } from "@radix-ui/react-icons"
import { useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { toast } from "react-toastify"
import { VerifyEmailDocument } from "src/__generated__/types"
import Button from "../ui/Button"
import AuthLayout from "./AuthLayout"
import { useAuth } from "./AuthProvider"

/** Where the emailed confirmation link lands: confirms the address, then signs in. */
const VerifyEmailPage = () => {
  const { token = "" } = useParams()
  const [verifyEmail] = useMutation(VerifyEmailDocument)
  const { startSession } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  // The link works once, so StrictMode's second effect run mustn't send it again
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true

    verifyEmail({ variables: { token } })
      .then((res) => {
        const value = res.data?.verifyEmail?.token
        if (!value) throw new Error("No token")
        startSession(value)
        toast.success("Email confirmed. Welcome to Housemate!")
        navigate("/dashboard", { replace: true })
      })
      .catch((e) => setError(CombinedGraphQLErrors.is(e) ? e.message : "Couldn't confirm your email"))
  }, [token, verifyEmail, startSession, navigate])

  if (!error) return <AuthLayout title="Confirming your email…" />

  return (
    <AuthLayout title="This link can't be used" subtitle={error}>
      <div className="flex flex-col items-start gap-4">
        <CrossCircledIcon className="h-8 w-8 text-muted" aria-hidden />
        <Button variant="secondary" onClick={() => navigate("/login")}>Go to log in</Button>
      </div>
    </AuthLayout>
  )
}

export default VerifyEmailPage
