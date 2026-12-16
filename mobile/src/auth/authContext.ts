import { createContext, useContext } from "react"
import type { CurrentUserQuery, LoginMutationVariables } from "@/__generated__/types"

// Kept apart from AuthProvider.tsx so that file exports only a component (fast refresh keeps the
// same context across edits).

export type CurrentUser = NonNullable<CurrentUserQuery["currentUser"]>

/** Resolves to an error message to show, or null once signed in */
export type Login = (data: LoginMutationVariables) => Promise<string | null>

export type AuthType = {
  /** False until the stored token has been read from secure storage */
  ready: boolean
  signedIn: boolean
  login: Login
  logout: () => Promise<unknown>
  currentUser?: CurrentUser | null
}

export const AuthContext = createContext<AuthType | null>(null)

export const useAuth = () => {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>")
  return auth
}
