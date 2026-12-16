import { createContext, useContext } from "react"
import type { CurrentUserQuery, LoginMutationVariables, SignupMutationVariables } from "@/__generated__/types"

// Kept apart from AuthProvider.tsx so that file exports only a component (fast refresh keeps the
// same context across edits).

export type CurrentUser = NonNullable<CurrentUserQuery["currentUser"]>

/** Resolves once signed in, or after showing why not */
export type Login = (data: LoginMutationVariables) => Promise<void>
/** Resolves true once a confirmation email is on its way (the account needs verifying before login) */
export type Signup = (data: SignupMutationVariables) => Promise<boolean>

export type AuthType = {
  /** False until the stored token has been read from secure storage */
  ready: boolean
  signedIn: boolean
  login: Login
  signup: Signup
  logout: () => Promise<unknown>
  /** Carry on with a new token from a mutation handled elsewhere (changing the password, signing out other devices) */
  startSession: (token: string) => Promise<void>
  currentUser?: CurrentUser | null
}

export const AuthContext = createContext<AuthType | null>(null)

export const useAuth = () => {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>")
  return auth
}
