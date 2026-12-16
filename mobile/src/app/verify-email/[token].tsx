import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { View } from "react-native"
import { VerifyEmailDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import AuthLayout from "@/components/auth/AuthLayout"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import Icon from "@/components/ui/Icon"
import { useTheme } from "@/lib/theme"

/** Where the emailed confirmation link lands: confirms the address, then signs in. */
export default function VerifyEmailScreen() {
  const { colors } = useTheme()
  const { token = "" } = useLocalSearchParams<{ token: string }>()
  const [verifyEmail] = useMutation(VerifyEmailDocument)
  const { startSession } = useAuth()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  // The link works once, so a second effect run mustn't send it again
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    verifyEmail({ variables: { token } })
      .then(async (res) => {
        const value = res.data?.verifyEmail?.token
        if (!value) throw new Error("No token")
        await startSession(value)
        toast.success("Email confirmed. Welcome to No Butler!")
        router.replace("/")
      })
      .catch((e) => setError(CombinedGraphQLErrors.is(e) ? e.message : "Couldn't confirm your email"))
  }, [token, verifyEmail, startSession, router])

  if (!error) return <AuthLayout title="Confirming your email…" />

  return (
    <AuthLayout title="This link can't be used" subtitle={error}>
      <View style={{ alignItems: "flex-start", gap: 16 }}>
        <Icon name="CrossCircled" size={32} color={colors.muted} />
        <Button variant="secondary" onPress={() => router.replace("/login")}>Go to log in</Button>
      </View>
    </AuthLayout>
  )
}
