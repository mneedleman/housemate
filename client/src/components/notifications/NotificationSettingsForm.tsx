import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { ChevronDownIcon } from "@radix-ui/react-icons"
import { useEffect, useState } from "react"
import { toast } from "react-toastify"
import {
  HouseholdsDocument,
  SendTestNotificationDocument,
  SetHouseholdRemindersMutedDocument,
  type UpdateSettingsMutationVariables,
  SubscribeToPushDocument,
  UnsubscribeFromPushDocument,
  UpdateSettingsDocument,
  WebPushPublicKeyDocument,
} from "src/__generated__/types"
import { useAuth } from "../auth/authContext"
import { descriptionClass, fieldClass, labelClass } from "../forms/fieldStyles"
import Button from "../ui/Button"
import TimeZonePicker from "./TimeZonePicker"
import {
  browserTimeZone,
  currentPushSubscription,
  needsHomeScreenInstall,
  pushSupported,
  PushUnavailable,
  subscribeToPush,
} from "src/utils/push"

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

/**
 * Which households reminders and overdue notices come from. Hidden with only one household:
 * there, the overdue checkboxes and push toggle say more clearly what turning it off would do.
 */
const HouseholdReminders = () => {
  const { data } = useQuery(HouseholdsDocument)
  const [setMuted] = useMutation(SetHouseholdRemindersMutedDocument)
  const households = data?.households ?? []

  if (households.length < 2) return null

  // The response carries the household's id, so the cache (and the Households page) update with it
  const save = (id: string, muted: boolean) =>
    setMuted({ variables: { id, muted } })
      .then(() => toast.success("Saved"))
      .catch((error) => toast.error(errorMessage(error, "Couldn't save that setting")))

  return (
    <fieldset>
      <legend className={labelClass}>Households</legend>
      <span className={descriptionClass}>Get reminders and overdue notices for tasks in:</span>
      <div className="flex flex-col gap-2">
        {households.map(({ id, name, remindersMuted }) => (
          <label key={id} className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-accent"
              checked={!remindersMuted}
              onChange={(e) => save(id, !e.target.checked)}
            />
            <span className="truncate">{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Whether this device gets push notifications, and turning them on or off */
const PushToggle = () => {
  const { data, loading } = useQuery(WebPushPublicKeyDocument)
  // currentUser says whether push is on anywhere, which decides if the timeline offers it
  const [subscribe] = useMutation(SubscribeToPushDocument, { refetchQueries: ["currentUser"] })
  const [unsubscribe] = useMutation(UnsubscribeFromPushDocument, { refetchQueries: ["currentUser"] })
  // null while checking
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const publicKey = data?.webPushPublicKey

  useEffect(() => {
    currentPushSubscription().then((s) => setSubscribed(!!s)).catch(() => setSubscribed(false))
  }, [])

  const turnOn = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      await subscribe({ variables: await subscribeToPush(publicKey) })
      setSubscribed(true)
      toast.success("Push notifications are on for this device")
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't turn on push notifications"))
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async () => {
    setBusy(true)
    try {
      const subscription = await currentPushSubscription()
      if (subscription) {
        await unsubscribe({ variables: { endpoint: subscription.endpoint } })
        await subscription.unsubscribe()
      }
      setSubscribed(false)
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't turn off push notifications"))
    } finally {
      setBusy(false)
    }
  }

  let status: string | null = null
  if (!pushSupported() || needsHomeScreenInstall()) {
    status = needsHomeScreenInstall()
      ? "To get push notifications on an iPhone or iPad, add No Butler to your Home Screen (Share → Add to Home Screen) and open it from there."
      : "This browser doesn't support push notifications."
  } else if (!loading && !publicKey) {
    status = "Push notifications aren't set up on this server."
  }

  return (
    <div>
      <p className={labelClass}>Push notifications</p>
      <span className={descriptionClass}>
        Notifications also show on this device's lock screen, even when No Butler is closed.
      </span>
      {status ? (
        <p className="text-sm text-muted">{status}</p>
      ) : subscribed ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">On for this device</p>
          <Button variant="secondary" size="sm" onClick={turnOff} loading={busy}>Turn off</Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={turnOn} loading={busy || subscribed === null} disabled={!publicKey}>
          Turn on for this device
        </Button>
      )}
    </div>
  )
}

/** Sends a notification now, to check it shows in the bell and arrives on devices with push on */
const TestNotification = () => {
  const [send, { loading }] = useMutation(SendTestNotificationDocument)
  const onClick = () =>
    send()
      .then(() => toast.success("Sent. It should show up in a few seconds."))
      .catch((error) => toast.error(errorMessage(error, "Couldn't send a test notification")))

  return (
    <div className="border-t border-line pt-5">
      <Button variant="secondary" onClick={onClick} loading={loading}>Send test notification</Button>
    </div>
  )
}

/** When reminders arrive, and push notifications on this device */
const NotificationSettingsForm = () => {
  const { currentUser } = useAuth()
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  const deviceZone = browserTimeZone()

  // Saves as soon as it's changed; the response updates currentUser in the cache
  const save = (variables: UpdateSettingsMutationVariables) =>
    updateSettings({ variables })
      .then(() => toast.success("Saved"))
      .catch((error) => toast.error(errorMessage(error, "Couldn't save that setting")))

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        You'll be reminded about tasks assigned to you or to nobody: monthly ones the day before they're due,
        and yearly ones a week before.
      </p>

      <HouseholdReminders />

      <fieldset>
        <legend className={labelClass}>Overdue notices</legend>
        <div className="flex flex-col gap-2">
          {OVERDUE_NOTICES.map(({ setting, label }) => (
            <label key={setting} className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-accent"
                checked={currentUser?.[setting] ?? true}
                onChange={(e) => save({ [setting]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="notificationHour" className={labelClass}>Send reminders at</label>
        <div className="relative">
          <select
            id="notificationHour"
            className={`${fieldClass} appearance-none pr-10`}
            value={currentUser?.notificationHour ?? 9}
            onChange={(e) => save({ notificationHour: Number(e.target.value) })}
          >
            {HOURS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        </div>
      </div>

      <TimeZonePicker
        value={currentUser?.timeZone}
        manual={!!currentUser?.timeZoneManual}
        deviceZone={deviceZone}
        onChoose={(timeZone, timeZoneManual) => save({ timeZone, timeZoneManual })}
      />

      <PushToggle />

      <fieldset>
        <legend className={labelClass}>Suggestions</legend>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-accent"
            checked={currentUser?.suggestionsEnabled ?? true}
            onChange={(e) => save({ suggestionsEnabled: e.target.checked })}
          />
          <span>
            Suggest changes when a task keeps getting put off or goes overdue, such as repeating it less often or
            moving it to another day. Only you see them.
          </span>
        </label>
      </fieldset>

      <TestNotification />
    </div>
  )
}

export default NotificationSettingsForm
