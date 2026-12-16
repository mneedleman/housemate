import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { type ReactNode, useState } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import { SignOutOtherSessionsDocument, UpdateSettingsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import ChangeNameForm from "@/components/account/ChangeNameForm"
import ChangePasswordForm from "@/components/account/ChangePasswordForm"
import DeleteAccountForm from "@/components/account/DeleteAccountForm"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import NotificationSettingsForm from "@/components/notifications/NotificationSettingsForm"
import { toast } from "@/components/toast/toast"
import Avatar from "@/components/ui/Avatar"
import Card from "@/components/ui/Card"
import Icon, { type IconName } from "@/components/ui/Icon"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text, useTheme } from "@/lib/theme"

const SUPPORT_EMAIL = "support@nobutler.com"

type RowProps = {
  label: string
  icon: IconName
  onPress: () => void
  /** A second line, under the label */
  detail?: string
  tone?: "danger"
  /** A toggle: shows its state instead of a chevron */
  checked?: boolean
  /** Opens outside the app */
  external?: boolean
}

/** A settings row, as on the web's Account page */
const Row = ({ label, icon, onPress, detail, tone, checked, external }: RowProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const color = tone === "danger" ? colors.danger : colors.ink
  return (
    <Pressable
      accessibilityRole={checked === undefined ? (external ? "link" : "button") : "switch"}
      accessibilityState={checked === undefined ? undefined : { checked }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} size={18} color={tone === "danger" ? colors.danger : colors.muted} />
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color }]}>{label}</Text>
        {detail && <Text style={styles.rowDetail}>{detail}</Text>}
      </View>
      {checked !== undefined
        ? (checked ? <Icon name="Check" size={20} color={colors.accent} /> : <Text style={styles.off}>Off</Text>)
        : external ? <Icon name="ExternalLink" size={16} color={colors.muted} />
        : tone !== "danger" && <Icon name="ChevronRight" size={16} color={colors.muted} />}
    </Pressable>
  )
}

const Section = ({ title, children }: { title: string, children: ReactNode[] }) => {
  const styles = useStyles()
  return (
    <View>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      <Card style={styles.sectionCard}>
        {children.filter(Boolean).map((child, i) => <View key={i} style={i > 0 && styles.divider}>{child}</View>)}
      </Card>
    </View>
  )
}

type Dialog = "name" | "password" | "notifications" | "delete" | null

/** Your profile and settings, and the terms and privacy policy you agreed to */
export default function AccountScreen() {
  const styles = useStyles()
  const { currentUser, logout, startSession } = useAuth()
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)
  const [signOutOthers] = useMutation(SignOutOtherSessionsDocument)
  const [updateSettings] = useMutation(UpdateSettingsDocument)

  // The response updates currentUser in the cache, so items recolor right away
  const dynamicItemColors = !!currentUser?.dynamicItemColors
  const toggleDynamicItemColors = () =>
    updateSettings({ variables: { dynamicItemColors: !dynamicItemColors } }).catch(() => toast.error("Couldn't update that setting"))

  // Revokes every token, including this one, so carry on with the new token it returns
  const signOutOtherDevices = () =>
    signOutOthers()
      .then(async (res) => {
        const token = res.data?.signOutOtherSessions?.token
        if (!token) throw new Error("No token")
        await startSession(token)
        toast.success("Signed out of all other devices")
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't sign out other devices"))

  return (
    <Page gap={32}>
      <Card style={styles.profile}>
        <Avatar name={currentUser?.name} email={currentUser?.email} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>{currentUser?.name || "Signed in"}</Text>
          <Text style={styles.email} numberOfLines={1}>{currentUser?.email}</Text>
        </View>
      </Card>

      <Section title="Settings">
        <Row label="Dynamic item colors" icon="MixerHorizontal" checked={dynamicItemColors} onPress={toggleDynamicItemColors} />
        <Row label="Notifications" icon="Bell" onPress={() => setDialog("notifications")} />
        <Row label="Change name" icon="Person" onPress={() => setDialog("name")} />
        <Row label="Change password" icon="LockClosed" onPress={() => setDialog("password")} />
        <Row label="Sign out other devices" icon="Mobile" onPress={signOutOtherDevices} />
      </Section>

      <Section title="Terms and privacy">
        <Row label="Terms of Service" icon="FileText" external onPress={() => Linking.openURL(`${WEB_URL}/terms`)} />
        <Row label="Privacy Policy" icon="LockClosed" external onPress={() => Linking.openURL(`${WEB_URL}/privacy`)} />
        <Row label="Contact us" detail={SUPPORT_EMAIL} icon="EnvelopeClosed" external onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
      </Section>

      <Section title="Log out or delete your account">
        <Row label="Log out" icon="Exit" tone="danger" onPress={logout} />
        <Row label="Delete account" icon="Trash" tone="danger" onPress={() => setDialog("delete")} />
      </Section>

      <Modal open={dialog === "name"} onClose={close} title="Change name" description="What your housemates see you as.">
        <ChangeNameForm />
      </Modal>
      <Modal open={dialog === "password"} onClose={close} title="Change password"
        description="You'll stay signed in here; other devices will be signed out.">
        <ChangePasswordForm />
      </Modal>
      <Modal open={dialog === "notifications"} onClose={close} title="Notifications" description="Reminders and overdue notices for your tasks.">
        <NotificationSettingsForm />
      </Modal>
      <Modal open={dialog === "delete"} onClose={close} title="Delete your account?">
        {dialog === "delete" && <DeleteAccountForm />}
      </Modal>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  profile: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16 },
  name: { ...text.base, fontWeight: "500", color: colors.ink },
  email: { ...text.sm, color: colors.muted },
  sectionTitle: { ...text.sm, fontWeight: "500", color: colors.muted, marginBottom: 8, paddingHorizontal: 4 },
  sectionCard: { overflow: "hidden" },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12 },
  pressed: { backgroundColor: colors.raised },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { ...text["15"] },
  rowDetail: { ...text.sm, color: colors.muted },
  off: { ...text.sm, color: colors.muted },
}))
