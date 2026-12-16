import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { useLocalSearchParams, useRouter } from "expo-router"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import {
  AcceptInvitationDocument, InvitationDocument, type InvitationQuery, LoginDocument, SignupDocument,
} from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import AuthLayout from "@/components/auth/AuthLayout"
import TermsAgreement from "@/components/auth/TermsAgreement"
import FormInput from "@/components/forms/FormInput"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import Icon from "@/components/ui/Icon"
import { makeStyles, text, useTheme } from "@/lib/theme"

type Invitation = NonNullable<InvitationQuery["invitation"]>

// Everything household-scoped changes once you've joined
const AFTER_JOIN = ["currentUser", "households", "timelineItems", "leftovers"]

const errorMessage = (error: unknown, fallback: string) => (CombinedGraphQLErrors.is(error) ? error.message : fallback)

const closedMessages: Record<string, string> = {
  accepted: "This invitation has already been used.",
  canceled: "This invitation was canceled.",
  expired: "This invitation has expired. Ask whoever invited you to send a new one.",
}

/** Where an emailed invitation link lands: sign up, log in, or accept, then join the household. */
export default function InviteScreen() {
  const styles = useStyles()
  const { token = "" } = useLocalSearchParams<{ token: string }>()
  const { data, loading } = useQuery(InvitationDocument, { variables: { token } })
  const invitation = data?.invitation

  if (loading && !data) return <AuthLayout title="Loading invitation…" />

  if (!invitation || invitation.status !== "pending") {
    return (
      <AuthLayout title="This invitation can't be used"
        subtitle={invitation ? closedMessages[invitation.status] : "The link isn't valid. Check you copied all of it."}>
        <Closed />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={`Join ${invitation.householdName}`}
      subtitle={<>{invitation.inviterName} invited <Text style={styles.strong}>{invitation.email}</Text> to share chores and leftovers.</>}
    >
      <Pending invitation={invitation} token={token} />
    </AuthLayout>
  )
}

const Closed = () => {
  const { colors } = useTheme()
  const router = useRouter()
  const { signedIn } = useAuth()
  return (
    <View style={{ alignItems: "flex-start", gap: 16 }}>
      <Icon name="CrossCircled" size={32} color={colors.muted} />
      <Button variant="secondary" onPress={() => router.replace(signedIn ? "/" : "/login")}>
        {signedIn ? "Go to your dashboard" : "Go to log in"}
      </Button>
    </View>
  )
}

type PendingProps = { invitation: Invitation, token: string }

const Pending = ({ invitation, token }: PendingProps) => {
  const { signedIn, currentUser } = useAuth()

  if (signedIn) {
    // Wait for the current user so we know whether the emails match
    if (!currentUser) return null
    return currentUser.email === invitation.email
      ? <AcceptAsCurrentUser invitation={invitation} token={token} />
      : <WrongAccount invitation={invitation} signedInAs={currentUser.email} />
  }

  return invitation.accountExists
    ? <LogInAndAccept invitation={invitation} token={token} />
    : <SignUpAndAccept invitation={invitation} token={token} />
}

const useJoined = (householdName: string) => {
  const router = useRouter()
  return () => {
    toast.success(`Welcome to ${householdName}!`)
    router.replace("/")
  }
}

const AcceptAsCurrentUser = ({ invitation, token }: PendingProps) => {
  const [accept, { loading }] = useMutation(AcceptInvitationDocument, { variables: { token }, refetchQueries: AFTER_JOIN })
  const joined = useJoined(invitation.householdName)
  return (
    <Button block size="lg" loading={loading}
      onPress={() => accept().then(joined).catch((e) => toast.error(errorMessage(e, "Couldn't accept the invitation")))}>
      {`Join ${invitation.householdName}`}
    </Button>
  )
}

// Logging out keeps this screen open (it's reachable signed in or out), so they carry on here
const WrongAccount = ({ invitation, signedInAs }: { invitation: Invitation, signedInAs: string }) => {
  const styles = useStyles()
  const { logout } = useAuth()
  return (
    <View style={styles.form}>
      <Text style={styles.warning}>
        You&apos;re logged in as <Text style={styles.bold}>{signedInAs}</Text>, but this invitation is for{" "}
        <Text style={styles.bold}>{invitation.email}</Text>.
      </Text>
      <Button block variant="secondary" onPress={() => logout()}>{`Log out and continue as ${invitation.email}`}</Button>
    </View>
  )
}

type SignupValues = { name: string, password: string }

const SignUpAndAccept = ({ invitation, token }: PendingProps) => {
  const styles = useStyles()
  const [signup] = useMutation(SignupDocument)
  const { startSession } = useAuth()
  const joined = useJoined(invitation.householdName)
  const formMethods = useForm<SignupValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  // The server joins the household as part of signup, and the invitation proves the email address
  const submit = handleSubmit(({ name, password }) =>
    signup({ variables: { name, password, email: invitation.email, invitationToken: token } })
      .then(async (res) => {
        const value = res.data?.signup?.token
        if (!value) throw new Error("No token")
        await startSession(value)
        joined()
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't create your account"))))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <Text style={styles.muted}>Create an account to join. You&apos;ll sign in with this email address.</Text>
        <FormInput<SignupValues> name="name" label="Name" autoComplete="name" textContentType="name" placeholder="Alex Rivera"
          icon="Person" errorMessage="Tell us what to call you" required />
        <FormInput<SignupValues> name="password" label="Password" secureTextEntry autoComplete="new-password" textContentType="newPassword"
          placeholder="At least 8 characters" icon="LockClosed" errorMessage="Password is required"
          validate={(value) => String(value ?? "").length >= 8 || "Use at least 8 characters"} required />
        <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Create account and join</Button>
        <TermsAgreement />
      </View>
    </FormProvider>
  )
}

type LoginValues = { password: string }

const LogInAndAccept = ({ invitation, token }: PendingProps) => {
  const styles = useStyles()
  const [login] = useMutation(LoginDocument)
  const [accept] = useMutation(AcceptInvitationDocument, { refetchQueries: AFTER_JOIN })
  const { startSession } = useAuth()
  const joined = useJoined(invitation.householdName)
  const formMethods = useForm<LoginValues>()
  const { handleSubmit, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(({ password }) =>
    login({ variables: { email: invitation.email, password } })
      .then(async (res) => {
        const value = res.data?.login?.token
        if (!value) {
          toast.error("That password didn't match")
          return
        }
        // Stores the token before accepting, so the accept request is authenticated
        await startSession(value)
        await accept({ variables: { token } })
        joined()
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't accept the invitation"))))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        <Text style={styles.muted}>You already have an account. Log in to join.</Text>
        <FormInput<LoginValues> name="password" label="Password" secureTextEntry autoComplete="current-password" textContentType="password"
          placeholder="••••••••" icon="LockClosed" errorMessage="Enter your password" required />
        <Button size="lg" block loading={isSubmitting} onPress={() => submit()} style={styles.submit}>Log in and join</Button>
      </View>
    </FormProvider>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  muted: { ...text.sm, color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
  submit: { marginTop: 8 },
  warning: { ...text.sm, color: colors.warn, backgroundColor: colors.warnSoft, borderRadius: 12, padding: 16, overflow: "hidden" },
  bold: { fontWeight: "500" },
}))
