import { CombinedGraphQLErrors } from "@apollo/client"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import { useEffect, useState } from "react"
import { Text, View } from "react-native"
import {
  HouseholdsDocument, SendTestNotificationDocument, SetHouseholdRemindersMutedDocument, UpdateSettingsDocument,
  type UpdateSettingsMutationVariables,
} from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { PushUnavailable, registeredPushToken, turnOffPush, turnOnPush } from "@/lib/push"
import { makeStyles, text } from "@/lib/theme"
import { deviceTimeZone } from "@/utils/deviceTimeZone"
import { useFieldStyles } from "../forms/fieldStyles"
import Select from "../forms/Select"
import { toast } from "../toast/toast"
import Button from "../ui/Button"
import Checkbox from "../ui/Checkbox"
import TimeZonePicker from "./TimeZonePicker"

const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  value: hour,
  label: new Date(2000, 0, 1, hour).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
}))

const OVERDUE_NOTICES = [
  { setting: "notifyOverdue1Day", label: "When a task is 1 day overdue" },
  { setting: "notifyOverdue5Days", label: "When a task is 5 days overdue" },
] as const

const errorMessage = (error: unknown, fallback: string) =>
  CombinedGraphQLErrors.is(error) || error instanceof PushUnavailable ? error.message : fallback

/** Whether this phone gets push notifications, and turning them on or off */
const PushToggle = () => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const apollo = useApolloClient()
  // null while checking
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    registeredPushToken().then((token) => setOn(!!token)).catch(() => setOn(false))
  }, [])

  const change = async (turningOn: boolean) => {
    setBusy(true)
    try {
      await (turningOn ? turnOnPush(apollo) : turnOffPush(apollo))
      setOn(turningOn)
      toast.success(turningOn ? "Push notifications are on for this phone" : "Push notifications are off for this phone")
    } catch (error) {
      toast.error(errorMessage(error, turningOn ? "Couldn't turn on push notifications" : "Couldn't turn off push notifications"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View>
      <Text style={fieldStyles.label}>Push notifications</Text>
      <Text style={fieldStyles.description}>Notifications also show on this phone&apos;s lock screen, even when No Butler is closed.</Text>
      {on ? (
        <View style={styles.pushRow}>
          <Text style={styles.ink}>On for this phone</Text>
          <Button variant="secondary" size="sm" loading={busy} onPress={() => change(false)}>Turn off</Button>
        </View>
      ) : (
        <Button variant="secondary" loading={busy || on === null} onPress={() => change(true)}>Turn on for this phone</Button>
      )}
    </View>
  )
}

/** Sends a notification now, to check it shows in the bell and arrives on devices with push on */
const TestNotification = () => {
  const styles = useStyles()
  const [send, { loading }] = useMutation(SendTestNotificationDocument)
  const onPress = () =>
    send()
      .then(() => toast.success("Sent. It should show up in a few seconds."))
      .catch((error) => toast.error(errorMessage(error, "Couldn't send a test notification")))

  return (
    <View style={styles.test}>
      <Button variant="secondary" loading={loading} onPress={onPress}>Send test notification</Button>
    </View>
  )
}

/** Which households reminders come from. Hidden with only one household. */
const HouseholdReminders = () => {
  const fieldStyles = useFieldStyles()
  const { data } = useQuery(HouseholdsDocument)
  const [setMuted] = useMutation(SetHouseholdRemindersMutedDocument)
  const households = data?.households ?? []
  if (households.length < 2) return null

  const save = (id: string, muted: boolean) =>
    setMuted({ variables: { id, muted } })
      .then(() => toast.success("Saved"))
      .catch((error) => toast.error(errorMessage(error, "Couldn't save that setting")))

  return (
    <View>
      <Text style={fieldStyles.label}>Households</Text>
      <Text style={fieldStyles.description}>Get reminders and overdue notices for tasks in:</Text>
      {households.map(({ id, name, remindersMuted }) => (
        <Checkbox key={id} checked={!remindersMuted} onChange={(on) => save(id, !on)} label={name} />
      ))}
    </View>
  )
}

/** When reminders arrive, and push notifications on this phone */
const NotificationSettingsForm = () => {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { currentUser } = useAuth()
  const [updateSettings] = useMutation(UpdateSettingsDocument)

  // Saves as soon as it's changed; the response updates currentUser in the cache
  const save = (variables: UpdateSettingsMutationVariables) =>
    updateSettings({ variables })
      .then(() => toast.success("Saved"))
      .catch((error) => toast.error(errorMessage(error, "Couldn't save that setting")))

  return (
    <View style={styles.form}>
      <Text style={styles.muted}>
        You&apos;ll be reminded about tasks assigned to you or to nobody: monthly ones the day before they&apos;re due,
        and yearly ones a week before.
      </Text>

      <HouseholdReminders />

      <View>
        <Text style={fieldStyles.label}>Overdue notices</Text>
        {OVERDUE_NOTICES.map(({ setting, label }) => (
          <Checkbox key={setting} checked={currentUser?.[setting] ?? true} onChange={(on) => save({ [setting]: on })} label={label} />
        ))}
      </View>

      <View>
        <Text style={fieldStyles.label}>Send reminders at</Text>
        <Select value={currentUser?.notificationHour ?? 9} options={HOURS} title="Send reminders at"
          accessibilityLabel="Send reminders at" onChange={(notificationHour) => save({ notificationHour })} />
      </View>

      <TimeZonePicker
        value={currentUser?.timeZone}
        manual={!!currentUser?.timeZoneManual}
        deviceZone={deviceTimeZone()}
        onChoose={(timeZone, timeZoneManual) => save({ timeZone, timeZoneManual })}
      />

      <PushToggle />

      <View>
        <Text style={fieldStyles.label}>Suggestions</Text>
        <Checkbox
          checked={currentUser?.suggestionsEnabled ?? true}
          onChange={(on) => save({ suggestionsEnabled: on })}
          label="Suggest changes when a task keeps getting put off or goes overdue, such as repeating it less often or moving it to another day. Only you see them."
        />
      </View>

      <TestNotification />
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 24, paddingBottom: 8 },
  muted: { ...text.sm, color: colors.muted },
  ink: { ...text.sm, color: colors.ink },
  pushRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  test: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 20 },
}))

export default NotificationSettingsForm
