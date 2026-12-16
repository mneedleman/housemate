import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { FormProvider, useForm } from "react-hook-form"
import { Text, View } from "react-native"
import { CancelInvitationDocument, InviteToHouseholdDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import { shortDate, toDate } from "@/utils/dateUtils"
import FormInput from "../forms/FormInput"
import { toast } from "../toast/toast"
import Button from "../ui/Button"

export type PendingInvitation = { id: string, email: string, expiresAt: string }

type Props = { householdId: string, pending: PendingInvitation[] }

const errorMessage = (error: unknown, fallback: string) => (CombinedGraphQLErrors.is(error) ? error.message : fallback)

const EMAIL = /^\S+@\S+\.\S+$/

/** Owner-only: invite by email, and see/resend/cancel invitations that haven't been accepted. */
const HouseholdInvites = ({ householdId, pending }: Props) => {
  const styles = useStyles()
  const [invite] = useMutation(InviteToHouseholdDocument, { refetchQueries: ["households"] })
  const formMethods = useForm<{ email: string }>({ defaultValues: { email: "" } })
  const { handleSubmit, reset, formState: { isSubmitting } } = formMethods

  const submit = handleSubmit(({ email }) =>
    invite({ variables: { householdId, email } })
      .then(() => {
        toast.success(`Invitation sent to ${email.trim().toLowerCase()}`)
        reset()
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't send that invitation"))))

  return (
    <View style={styles.wrap}>
      <FormProvider {...formMethods}>
        <View style={styles.inviteRow}>
          <View style={styles.flex}>
            <FormInput<{ email: string }> name="email" label="Invite someone" placeholder="their@email.com" icon="EnvelopeClosed"
              keyboardType="email-address" autoCapitalize="none" autoComplete="off" errorMessage="Enter an email address" required
              validate={(value) => EMAIL.test(String(value ?? "").trim()) || "That doesn't look like an email address"}
              returnKeyType="send" onSubmitEditing={() => submit()} />
          </View>
          {/* Lines the button up with the input (below the label) */}
          <Button loading={isSubmitting} style={styles.send} onPress={() => submit()}>Send</Button>
        </View>
      </FormProvider>

      {pending.length > 0 && (
        <View>
          <Text style={styles.heading}>Pending invitations</Text>
          <View style={styles.list}>
            {pending.map((invitation, index) => (
              <PendingRow key={invitation.id} householdId={householdId} invitation={invitation} first={index === 0} />
            ))}
          </View>
        </View>
      )}
    </View>
  )
}

const PendingRow = ({ householdId, invitation, first }: { householdId: string, invitation: PendingInvitation, first: boolean }) => {
  const styles = useStyles()
  const [cancel, { loading: canceling }] = useMutation(CancelInvitationDocument, {
    variables: { id: invitation.id },
    refetchQueries: ["households"],
  })
  // Re-inviting sends a fresh link and makes the old one stop working
  const [resend, { loading: resending }] = useMutation(InviteToHouseholdDocument, {
    variables: { householdId, email: invitation.email },
    refetchQueries: ["households"],
  })
  const expires = toDate(invitation.expiresAt)

  return (
    <View style={[styles.row, !first && styles.divider]}>
      <View style={styles.flex}>
        <Text style={styles.email} numberOfLines={1}>{invitation.email}</Text>
        {expires && <Text style={styles.small}>Expires {shortDate(expires)}</Text>}
      </View>
      <Button variant="ghost" size="sm" loading={resending}
        onPress={() => resend()
          .then(() => toast.success(`Sent a new invitation to ${invitation.email}`))
          .catch((e) => toast.error(errorMessage(e, "Couldn't resend that invitation")))}>
        Resend
      </Button>
      <Button variant="danger-ghost" size="sm" loading={canceling}
        onPress={() => cancel()
          .then(() => toast.success(`Canceled the invitation to ${invitation.email}`))
          .catch((e) => toast.error(errorMessage(e, "Couldn't cancel that invitation")))}>
        Cancel
      </Button>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: { gap: 12, borderTopWidth: 1, borderTopColor: colors.line, padding: 16 },
  inviteRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  send: { marginTop: 26 },
  heading: { ...text.sm, fontWeight: "500", color: colors.ink, marginBottom: 6 },
  list: { borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  email: { ...text.sm, fontWeight: "500", color: colors.ink },
  small: { ...text.xs, color: colors.muted },
}))

export default HouseholdInvites
