import { DotsVerticalIcon, QuestionMarkCircledIcon, Share2Icon } from "@radix-ui/react-icons"
import { type ReactNode, useState } from "react"
import { toast } from "react-toastify"
import {
  isStandalone,
  platform,
  type Platform,
  setInstallHelpHidden,
  useInstallHelpHidden,
  useInstallPrompt,
} from "src/utils/install"
import Modal from "../modal/Modal"
import Button from "../ui/Button"

const STEPS: Record<Exclude<Platform, "other">, { title: string, steps: ReactNode[] }> = {
  ios: {
    title: "iPhone and iPad",
    steps: [
      <>Open Housemate in <strong>Safari</strong>.</>,
      <>Tap the <strong>Share</strong> button <Share2Icon className="inline h-4 w-4 align-text-bottom" aria-label="Share" /> in the toolbar.</>,
      <>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</>,
      <>Open Housemate from its new icon on your Home Screen.</>,
    ],
  },
  android: {
    title: "Android",
    steps: [
      <>Open Housemate in <strong>Chrome</strong>.</>,
      <>Tap the menu <DotsVerticalIcon className="inline h-4 w-4 align-text-bottom" aria-label="menu" /> in the top corner.</>,
      <>Tap <strong>Add to Home screen</strong> (or <strong>Install app</strong>), then <strong>Install</strong>.</>,
      <>Open Housemate from its new icon on your Home Screen.</>,
    ],
  },
}

const Steps = ({ title, steps }: { title: string, steps: ReactNode[] }) => (
  <section>
    <h3 className="mb-2 text-sm font-semibold">{title}</h3>
    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink marker:text-muted">
      {steps.map((step, i) => <li key={i}>{step}</li>)}
    </ol>
  </section>
)

const InstallHelpContent = ({ onDone }: { onDone: () => void }) => {
  const install = useInstallPrompt()
  const hidden = useInstallHelpHidden()
  const current = platform()
  // The steps for this phone first; the others too, in case it's guessed wrong or they're helping someone
  const order: (keyof typeof STEPS)[] = current === "android" ? ["android", "ios"] : ["ios", "android"]

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">
        Housemate opens full screen like any other app. On iPhone and iPad, it's also the only way to get push
        notifications.
      </p>
      {install && (
        <Button block onClick={() => install().then((installed) => installed && onDone())}>
          Install Housemate
        </Button>
      )}
      {order.map((key) => <Steps key={key} {...STEPS[key]} />)}
      <div className="flex flex-col items-start gap-1 border-t border-line pt-4">
        {hidden ? (
          <Button variant="ghost" size="sm" onClick={() => { setInstallHelpHidden(false); onDone() }}>
            Show the help button again
          </Button>
        ) : (
          <>
            <p className="text-xs text-muted">Already added it, or not interested?</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setInstallHelpHidden(true)
                onDone()
                toast.info("Hidden. These steps are still in your account menu.")
              }}
            >
              Hide this button
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** The steps, in a sheet; also opened from the account menu once the header button is hidden */
export const InstallHelpSheet = ({ open, onClose }: { open: boolean, onClose: () => void }) => (
  <Modal open={open} onClose={onClose} title="Add Housemate to your Home Screen">
    <InstallHelpContent onDone={onClose} />
  </Modal>
)

/**
 * Phones only: how to add the app to the Home Screen. Hidden once it's opened from there, or
 * when they've chosen to hide it on this device.
 */
const InstallHelp = () => {
  const [open, setOpen] = useState(false)
  const hidden = useInstallHelpHidden()
  if (isStandalone() || (hidden && !open)) return null

  return (
    <>
      <button
        type="button"
        aria-label="Add to Home Screen"
        title="Add to Home Screen"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink md:hidden"
      >
        <QuestionMarkCircledIcon className="h-5 w-5" />
      </button>
      <InstallHelpSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export default InstallHelp
