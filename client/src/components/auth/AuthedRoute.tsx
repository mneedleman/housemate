import { type PropsWithChildren } from "react"
import { Navigate } from "react-router"
import AppShell from "../layout/AppShell"
import { useAuth } from "./authContext"
import TermsPrompt from "./TermsPrompt"

const AuthedRoute = ({ children }: PropsWithChildren) => {
  const { token, currentUser } = useAuth();

  if (!token) {
    return <Navigate to="/login" replace />
  }

  // Until they've agreed to the current terms, that's all they see. Unknown (still loading) lets
  // the app through, so it never flashes up for everyone else.
  if (currentUser?.termsAccepted === false) {
    return <TermsPrompt />
  }

  return <AppShell>{children}</AppShell>
}

export default AuthedRoute
