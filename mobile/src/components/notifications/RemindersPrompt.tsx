import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import * as Notifications from "expo-notifications"
import { useEffect, useState } from "react"
import { Text, View } from "react-native"
import { SuggestionDocument, UpdateSettingsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { PushUnavailable, registeredPushToken, turnOnPush } from "@/lib/push"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { toast } from "../toast/toast"
import Button, { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import Icon from "../ui/Icon"

// Enough tasks that reminders are worth having, without asking on someone's first visit
const MIN_TASKS = 3

/**
 * A card on the timeline offering to turn on push notifications in one tap. Shows only when push
 * isn't on, on this phone or any other device, and notifications aren't refused in Settings. Once
 * dismissed, on any device, it never shows again. It waits while a suggestion is showing, so the
 * timeline never asks two things at once.
 */
const RemindersPrompt = ({ taskCount }: { taskCount: number }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const apollo = useApolloClient()
  const { currentUser } = useAuth()
  // SuggestionCard fetches it; this only reads what's cached
  const { data: suggestionData } = useQuery(SuggestionDocument, { fetchPolicy: "cache-only" })
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  // null while checking: whether push is on here, or can be asked for
  const [possible, setPossible] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  // Hides it straight away, before the server answers
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    Promise.all([registeredPushToken(), Notifications.getPermissionsAsync()])
      .then(([token, { granted, canAskAgain }]) => setPossible(!token && (granted || canAskAgain)))
      .catch(() => setPossible(false))
  }, [])

  const show = !hidden && possible === true && taskCount >= MIN_TASKS && !suggestionData?.suggestion &&
    !!currentUser && currentUser.remindersPromptDismissed === false && currentUser.hasPushSubscription === false
  if (!show) return null

  const dismiss = () => {
    setHidden(true)
    updateSettings({ variables: { dismissRemindersPrompt: true } }).catch(() => { })
  }

  const turnOn = async () => {
    setBusy(true)
    try {
      await turnOnPush(apollo)
      setHidden(true)
      toast.success("Reminders are on for this phone")
    } catch (error) {
      // Refused in the system's own prompt: asking again here would only nag
      const { canAskAgain, granted } = await Notifications.getPermissionsAsync().catch(() => ({ canAskAgain: true, granted: false }))
      if (!granted && !canAskAgain) {
        dismiss()
        toast.info("Notifications are off. You can allow them in Settings later.")
      } else {
        toast.error(error instanceof PushUnavailable ? error.message : "Couldn't turn on reminders")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card style={styles.card} accessibilityLabel="Reminders">
      <View style={styles.icon}><Icon name="Bell" size={20} color={colors.accentSoftInk} /></View>
      <View style={styles.flex}>
        <Text style={styles.title}>Get a heads-up for what&apos;s due?</Text>
        <Text style={styles.muted}>Get a notification on this phone when a task needs doing, even when No Butler is closed.</Text>
        <View style={styles.action}>
          <Button loading={busy} onPress={turnOn}>Turn on reminders</Button>
        </View>
      </View>
      <IconButton icon="Cross2" label="Not now" onPress={dismiss} style={styles.close} />
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
  flex: { flex: 1, minWidth: 0 },
  title: { ...text.base, fontWeight: "600", color: colors.ink },
  muted: { ...text.sm, color: colors.muted, marginTop: 2 },
  action: { flexDirection: "row", marginTop: 12 },
  close: { marginRight: -8, marginTop: -8 },
}))

export default RemindersPrompt
