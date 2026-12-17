import { type PropsWithChildren } from "react"
import { Navigate } from "react-router"
import { useAuth } from "../auth/authContext"

/** Signed in, without the app's menus around it: a kid's own screen (KidModePage). */
const KidModeRoute = ({ children }: PropsWithChildren) => {
  const { token, currentUser } = useAuth()
  if (!token) return <Navigate to="/login" replace />
  if (currentUser?.termsAccepted === false) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

export default KidModeRoute
