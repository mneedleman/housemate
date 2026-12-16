import { CombinedGraphQLErrors } from "@apollo/client"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import { type PropsWithChildren, useEffect, useState } from "react"
import { CurrentUserDocument, LoginDocument, SignupDocument } from "@/__generated__/types"
import { toast } from "@/components/toast/toast"
import { API_URL } from "@/lib/config"
import { turnOffPush } from "@/lib/push"
import { clearToken, loadToken, saveToken } from "@/lib/token"
import { AuthContext, type Login, type Signup } from "./authContext"

const AuthProvider = ({ children }: PropsWithChildren) => {
  const apollo = useApolloClient()
  const [apiLogin] = useMutation(LoginDocument)
  const [apiSignup] = useMutation(SignupDocument)
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    loadToken()
      .then((token) => setSignedIn(!!token))
      .catch(() => setSignedIn(false))
      .finally(() => setReady(true))
  }, [])

  const { data } = useQuery(CurrentUserDocument, { skip: !signedIn })
  const currentUser = data?.currentUser

  // This phone stops getting the account's notifications first, while the token still works
  const logout = () =>
    turnOffPush(apollo, { refetch: false }).catch(() => {}).then(clearToken).then(() => {
      setSignedIn(false)
      // Drop the previous user's cached data so it can't flash for the next one
      return apollo.clearStore()
    })

  // The server answered but didn't recognise the token (expired or revoked): sign out
  const tokenRejected = signedIn && data !== undefined && data.currentUser === null
  useEffect(() => {
    if (!tokenRejected) return
    clearToken().then(() => {
      setSignedIn(false)
      toast.info("Your session expired. Please log in again.", { key: "session-expired" })
      return apollo.clearStore()
    })
  }, [tokenRejected, apollo])

  const login: Login = (variables) =>
    apiLogin({ variables }).then(async (res) => {
      const token = res.data?.login?.token
      // The server answered without a token: wrong email or password
      if (!token) {
        toast.error("That email and password didn't match")
        return
      }
      await saveToken(token)
      setSignedIn(true)
      toast.success("Welcome back!")
    }).catch((error) => {
      // Server messages (e.g. rate limiting) are shown as-is. Anything else means no answer at all,
      // which on a phone is usually the network, not the password.
      if (CombinedGraphQLErrors.is(error)) {
        toast.error(error.message)
        return
      }
      if (__DEV__) console.warn(`Login failed reaching ${API_URL}`, error)
      toast.error("Couldn't reach the server. Check your connection and try again.")
    })

  const startSession = async (token: string) => {
    await saveToken(token)
    setSignedIn(true)
  }

  // The same answer comes back whether or not the email already has an account: either way,
  // the next step is in that inbox
  const signup: Signup = (variables) =>
    apiSignup({ variables }).then((res) => {
      if (!res.data?.signup?.verificationSent) throw new Error("No confirmation sent")
      return true
    }).catch((error) => {
      // e.g. "Password is too short (minimum is 8 characters)"
      toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't create that account")
      return false
    })

  return (
    <AuthContext.Provider value={{ ready, signedIn, login, signup, logout, startSession, currentUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthProvider
