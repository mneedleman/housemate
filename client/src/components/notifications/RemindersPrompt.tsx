import { useMutation, useQuery } from "@apollo/client/react"
import { BellIcon, Cross2Icon } from "@radix-ui/react-icons"
import { useEffect, useState } from "react"
import { toast } from "react-toastify"
import {
  SubscribeToPushDocument,
  SuggestionDocument,
  UpdateSettingsDocument,
  WebPushPublicKeyDocument,
} from "src/__generated__/types"
import { currentPushSubscription, needsHomeScreenInstall, pushSupported, PushUnavailable, subscribeToPush } from "src/utils/push"
import { useAuth } from "../auth/authContext"
import Button, { IconButton } from "../ui/Button"
import Card from "../ui/Card"

// Enough tasks that reminders are worth having, without asking on someone's first visit
const MIN_TASKS = 3

/**
 * A card on the timeline offering to turn on push notifications in one tap. Shows only when
 * it can work here (push supported, not an iPhone that still needs the app on its Home Screen,
 * notifications not blocked) and push isn't already on, on this device or any other. Once
 * dismissed, on any device, it never shows again. It waits while a suggestion is showing, so
 * the timeline never asks two things at once.
 */
const RemindersPrompt = ({ taskCount }: { taskCount: number }) => {
  const { currentUser } = useAuth()
  const { data } = useQuery(WebPushPublicKeyDocument)
  // SuggestionCard fetches it; this only reads what's cached
  const { data: suggestionData } = useQuery(SuggestionDocument, { fetchPolicy: "cache-only" })
  const [subscribe] = useMutation(SubscribeToPushDocument, { refetchQueries: ["currentUser"] })
  const [updateSettings] = useMutation(UpdateSettingsDocument)
  // null while checking; the server only knows about devices that subscribed through it
  const [deviceSubscribed, setDeviceSubscribed] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  // Hides it straight away, before the server answers
  const [hidden, setHidden] = useState(false)
  const publicKey = data?.webPushPublicKey

  const possibleHere = pushSupported() && !needsHomeScreenInstall() && Notification.permission !== "denied"

  useEffect(() => {
    if (!possibleHere) return
    currentPushSubscription().then((s) => setDeviceSubscribed(!!s)).catch(() => setDeviceSubscribed(true))
  }, [possibleHere])

  const show = !hidden && possibleHere && !!publicKey && taskCount >= MIN_TASKS && deviceSubscribed === false &&
    !suggestionData?.suggestion &&
    !!currentUser && currentUser.remindersPromptDismissed === false && currentUser.hasPushSubscription === false
  if (!show) return null

  const dismiss = () => {
    setHidden(true)
    updateSettings({ variables: { dismissRemindersPrompt: true } }).catch(() => { })
  }

  const turnOn = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      await subscribe({ variables: await subscribeToPush(publicKey) })
      setHidden(true)
      toast.success("Reminders are on for this device")
    } catch (error) {
      // Refused in the browser's own prompt: asking again here would only nag
      if (Notification.permission === "denied") {
        dismiss()
        toast.info("Notifications are blocked. You can allow them in your browser's settings later.")
      } else {
        toast.error(error instanceof PushUnavailable ? error.message : "Couldn't turn on reminders")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="animate-fade-in flex items-start gap-3 p-4 sm:items-center sm:p-5" role="region" aria-label="Reminders">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-ink">
        <BellIcon className="h-5 w-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold tracking-tight">Get a heads-up for what's due?</h2>
          <p className="mt-0.5 text-sm text-muted">
            Get a notification on this device when a task needs doing, even when Housemate is closed.
          </p>
        </div>
        <Button className="self-start sm:self-auto" onClick={turnOn} loading={busy}>Turn on reminders</Button>
      </div>
      <IconButton label="Not now" onClick={dismiss} className="-mr-2 -mt-2 sm:mt-0">
        <Cross2Icon className="h-5 w-5" />
      </IconButton>
    </Card>
  )
}

export default RemindersPrompt
