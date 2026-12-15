import { CheckIcon, ChevronRightIcon, EnvelopeClosedIcon, ExternalLinkIcon, FileTextIcon, LockClosedIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import { cn } from "src/utils/cn"
import { useAuth } from "../auth/authContext"
import type { Option } from "../dropdown/DropMenu"
import Avatar from "../ui/Avatar"
import Card from "../ui/Card"
import useAccountActions from "./useAccountActions"

const SUPPORT_EMAIL = "support@housemate.info"

const rowClass =
  "flex min-h-13 w-full items-center gap-3 px-4 py-3 text-left text-[15px] transition-colors hover:bg-raised " +
  "[&>svg:first-child]:h-[18px] [&>svg:first-child]:w-[18px] [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-muted"

const Section = ({ title, children }: { title: string, children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="mb-2 px-1 text-sm font-medium text-muted">{title}</h2>
    <Card className="divide-y divide-line overflow-hidden">{children}</Card>
  </section>
)

/** An account action as a row: a toggle shows its state, anything else a chevron */
const ActionRow = ({ label, icon, onSelect, tone, checked }: Option) => (
  <button
    type="button"
    onClick={onSelect}
    role={checked === undefined ? undefined : "switch"}
    aria-checked={checked}
    className={cn(rowClass, tone === "danger" && "text-danger [&>svg:first-child]:text-danger")}
  >
    {icon}
    <span className="flex-1">{label}</span>
    {checked === undefined
      ? tone !== "danger" && <ChevronRightIcon className="h-4 w-4 text-muted" />
      : (
        <span className={cn("text-sm", checked ? "text-accent" : "text-muted")}>
          {checked ? <CheckIcon className="h-5 w-5" aria-hidden /> : "Off"}
        </span>
      )}
  </button>
)

/** A link to one of the public pages, opened in a new tab (the browser, from the installed app) */
const LinkRow = ({ href, icon, label }: { href: string, icon: ReactNode, label: string }) => (
  <a href={href} target="_blank" className={rowClass}>
    {icon}
    <span className="flex-1">{label}</span>
    <ExternalLinkIcon className="h-4 w-4 text-muted" aria-label="Opens in a new tab" />
  </a>
)

/** Your profile and settings, and the terms and privacy policy you agreed to. */
const AccountPage = () => {
  const { currentUser } = useAuth()
  const { preferences, accountChanges, logOut, deleteAccount, dialogs } = useAccountActions()

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8">
      <Card className="flex items-center gap-4 p-4">
        <Avatar name={currentUser?.name} email={currentUser?.email} />
        <div className="min-w-0">
          <p className="truncate font-medium">{currentUser?.name || "Signed in"}</p>
          <p className="truncate text-sm text-muted">{currentUser?.email}</p>
        </div>
      </Card>

      <Section title="Settings">
        {[...preferences, ...accountChanges].map((option) => <ActionRow key={option.label} {...option} />)}
      </Section>

      <Section title="Terms and privacy">
        <LinkRow href="/terms" icon={<FileTextIcon />} label="Terms of Service" />
        <LinkRow href="/privacy" icon={<LockClosedIcon />} label="Privacy Policy" />
        <a href={`mailto:${SUPPORT_EMAIL}`} className={rowClass}>
          <EnvelopeClosedIcon />
          <span className="flex-1">
            Contact us
            <span className="block text-sm text-muted">{SUPPORT_EMAIL}</span>
          </span>
        </a>
      </Section>

      <Section title="Log out or delete your account">
        {[logOut, deleteAccount].map((option) => <ActionRow key={option.label} {...option} />)}
      </Section>

      {dialogs}
    </div>
  )
}

export default AccountPage
