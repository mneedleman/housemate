import { createContext, useContext } from "react"
import type { To } from "react-router"
import type { CurrentUserQuery, LoginMutationVariables, SignupMutationVariables } from "src/__generated__/types"

// Kept apart from AuthProvider.tsx so that file exports only a component. Otherwise editing it in
// dev re-runs this createContext, and screens still under the old provider read the new, empty
// context: useAuth() returns null mid hot-reload.

export type CurrentUser = NonNullable<CurrentUserQuery["currentUser"]>

export type Login = (data: LoginMutationVariables, to: To) => Promise<void>
/** Resolves true once a confirmation email is on its way (the account needs verifying before login) */
export type Signup = (data: SignupMutationVariables) => Promise<boolean>

export type AuthType = {
  token: string | null
  login: Login
  signup: Signup
  /** Sign out, then go to `to` (default /login) */
  logout: (to?: To) => void
  /** Store a token from a mutation handled elsewhere (e.g. signing up from an invitation) */
  startSession: (token: string) => void
  signedIn: boolean
  currentUser?: CurrentUser | null
}

export const AuthContext = createContext<AuthType | null>(null);

export const useAuth = () => {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>")
  return auth
}
