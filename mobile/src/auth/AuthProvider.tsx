import { CombinedGraphQLErrors } from "@apollo/client"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import { type PropsWithChildren, useEffect, useState } from "react"
import { Alert } from "react-native"
import { CurrentUserDocument, LoginDocument } from "@/__generated__/types"
import { clearToken, loadToken, saveToken } from "@/lib/token"
import { AuthContext, type Login } from "./authContext"

const AuthProvider = ({ children }: PropsWithChildren) => {
  const apollo = useApolloClient()
  const [apiLogin] = useMutation(LoginDocument)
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

  const logout = () =>
    clearToken().then(() => {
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
      Alert.alert("Session expired", "Please log in again.")
      return apollo.clearStore()
    })
  }, [tokenRejected, apollo])

  const login: Login = async (variables) => {
    try {
      const res = await apiLogin({ variables })
      const token = res.data?.login?.token
      if (!token) return "That email and password didn't match"
      await saveToken(token)
      setSignedIn(true)
      return null
    } catch (error) {
      // Server messages (e.g. rate limiting) are shown as-is
      return CombinedGraphQLErrors.is(error) ? error.message : "Couldn't reach the server"
    }
  }

  return (
    <AuthContext.Provider value={{ ready, signedIn, login, logout, currentUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthProvider
