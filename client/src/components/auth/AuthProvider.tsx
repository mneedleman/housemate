import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import { CombinedGraphQLErrors } from "@apollo/client"
import * as Sentry from "@sentry/react"
import { type PropsWithChildren, useEffect, useState, useMemo } from "react";
import { type To, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { CurrentUserDocument, LoginDocument, SignupDocument } from "src/__generated__/types";
import { currentPushSubscription } from "src/utils/push";
import { clearOfflineData } from "../shopping/offlineShopping";
import { AuthContext, type Login, type Signup } from "./authContext";

const TOKEN_KEY = "housemate-bearer"

const AuthProvider = ({ children }: PropsWithChildren) => {
  const [apiLogin] = useMutation(LoginDocument)
  const [apiSignup] = useMutation(SignupDocument)
  const [token, setToken] = useState(localStorage.getItem(TOKEN_KEY) || null)
  const navigate = useNavigate()
  const apollo = useApolloClient()

  const { data } = useQuery(CurrentUserDocument, {
    skip: !token,
    // What was kept on this device shows at once (see restoreSnapshot), and is then refreshed
    fetchPolicy: "cache-and-network",
  })

  // With no connection the fetch fails and leaves no data, but the cache still has who it was
  const currentUser = (data ?? (token ? apollo.readQuery({ query: CurrentUserDocument }) : null))?.currentUser

  // Lets Sentry group errors by person; only the id is sent, not email or name
  const currentUserId = currentUser?.id
  useEffect(() => {
    Sentry.setUser(currentUserId ? { id: currentUserId } : null)
  }, [currentUserId])

  // The server answered but didn't recognise the token (expired or revoked): sign out
  const tokenRejected = !!token && data !== undefined && data.currentUser === null
  useEffect(() => {
    if (!tokenRejected) return
    localStorage.removeItem(TOKEN_KEY)
    clearOfflineData()
    toast.info("Your session expired. Please log in again.", { toastId: "session-expired" })
    apollo.clearStore().then(() => {
      setToken(null)
      navigate("/login")
    })
  }, [tokenRejected, apollo, navigate])

  const storeToken = (value: string) => {
    localStorage.setItem(TOKEN_KEY, value)
    setToken(value)
  }

  const login: Login = (data, to) =>
    apiLogin({ variables: data }).then(res => {
      const value = res.data?.login?.token
      if (!value) throw new Error("No token")
      storeToken(value)
      toast.success("Welcome back!")
      navigate(to)
    }).catch((error) => {
      // Server messages (e.g. rate limiting) are shown as-is; a null token means bad credentials
      toast.error(CombinedGraphQLErrors.is(error) ? error.message : "That email and password didn't match")
    })

  // The same answer comes back whether or not the email already has an account: either way,
  // the next step is in that inbox
  const signup: Signup = (data) =>
    apiSignup({ variables: data }).then(res => {
      if (!res.data?.signup?.verificationSent) throw new Error("No confirmation sent")
      return true
    }).catch((error) => {
      // e.g. "Password is too short (minimum is 8 characters)"
      toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't create that account")
      return false
    })

  const logout = (to: To = "/login") => {
    // This device stops getting their notifications. The server drops it the next time it tries
    // to send there, and whoever signs in next can turn push back on for themselves.
    currentPushSubscription().then((subscription) => subscription?.unsubscribe()).catch(() => {})
    // A system admin is also signed out of the feature flags dashboard (Admin::Gate), whose cookie
    // would otherwise keep it open for up to an hour, e.g. on a shared computer. no-cors: in dev the
    // API is another origin; the cookie still goes (same site), and there's nothing to read back.
    if (currentUser?.systemAdmin) {
      fetch(`${import.meta.env.VITE_API_URL ?? ""}/admin/sign_out`, { method: "POST", mode: "no-cors", credentials: "include", keepalive: true })
        .catch(() => {})
    }
    localStorage.removeItem(TOKEN_KEY)
    clearOfflineData()
    setToken(null)
    // Drop the previous user's cached data so it can't flash for the next one
    apollo.clearStore()
    navigate(to)
  }

  const signedIn = useMemo(() => !!token, [token])

  return (
    <AuthContext.Provider value={{ token, login, signup, logout, startSession: storeToken, signedIn, currentUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthProvider
