import { useMutation } from "@apollo/client/react"
import { BellIcon, CheckIcon, PauseIcon, ChevronDownIcon, Cross2Icon, ExitIcon, TrashIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { toast } from "react-toastify"
import { type PlanEnum, SetHouseholdDocument, SetHouseholdRemindersMutedDocument } from "src/__generated__/types"
import { cn } from "src/utils/cn"
import useToggle from "../../hooks/useToggle"
import { useAuth } from "../auth/authContext"
import Modal from "../modal/Modal"
import Avatar, { AvatarStack } from "../ui/Avatar"
import Badge from "../ui/Badge"
import Button, { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import DeleteHouseholdForm from "./DeleteHouseholdForm"
import HouseholdInvites, { type PendingInvitation } from "./HouseholdInvites"
import LeaveHouseholdForm from "./LeaveHouseholdForm"
import RemoveMemberForm from "./RemoveMemberForm"
import PauseForm from "../pauses/PauseForm"

type Member = { id: string, name?: string | null, email: string, isChild?: boolean }

type Props = {
  name: string
  users: Member[] | null | undefined
  id: string
  /** Whether the current user owns it (only owners can delete) */
  isOwner: boolean
  ownerEmail?: string | null
  /** Owner only */
  pendingInvitations?: PendingInvitation[] | null
  /** Yours here; deleted if you leave */
  myPrivateTaskCount: number
  /** Yours: no reminders or overdue notices for it */
  remindersMuted: boolean
  plan: PlanEnum
}

const HouseholdItem = ({ id, name, users, isOwner, ownerEmail, pendingInvitations, myPrivateTaskCount, remindersMuted, plan }: Props) => {
  const [showMembers, toggleShowMembers] = useToggle()
  const [deleteOpen, toggleDelete, setDeleteOpen] = useToggle()
  const [leaveOpen, toggleLeave, setLeaveOpen] = useToggle()
  const [pauseOpen, togglePause, setPauseOpen] = useToggle()
  const [removing, setRemoving] = useState<Member | null>(null)
  const { currentUser } = useAuth()
  const isCurrent = id === currentUser?.householdId
  const [setHousehold, { loading }] = useMutation(SetHouseholdDocument, {
    variables: { id },
    // currentUser carries householdId (moves the "Current" badge); the timeline is household-scoped
    refetchQueries: ["currentUser", "timelineItems"],
  })

  // The response carries remindersMuted, so the cache (and Notifications settings) update with it
  const [setMuted, { loading: muting }] = useMutation(SetHouseholdRemindersMutedDocument)

  const members = users ?? []

  const toggleMuted = () =>
    setMuted({ variables: { id, muted: !remindersMuted } })
      .then(() =>
        toast.success(remindersMuted ? `Reminders are back on for ${name}` : `You won't get reminders for ${name}`)
      )
      .catch(() => toast.error("Couldn't change reminders for this household"))

  const switchHere = () =>
    setHousehold()
      .then(() => toast.success(`Switched to ${name}`))
      .catch(() => toast.error("Couldn't switch households"))

  return (
    <Card className={cn("overflow-hidden", isCurrent && "border-accent/40 ring-1 ring-accent/20")}>
      <button
        type="button"
        onClick={toggleShowMembers}
        aria-expanded={showMembers}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-medium">{name}</h3>
            {isCurrent && <Badge tone="accent" icon={<CheckIcon className="h-3 w-3" />}>Current</Badge>}
            {plan === "plus" && <Badge tone="accent">Plus</Badge>}
            {remindersMuted && <Badge>Muted</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {members.length} {members.length === 1 ? "member" : "members"}
            {!!pendingInvitations?.length && <> · {pendingInvitations.length} invited</>}
          </p>
        </div>
        {/* On the narrowest phones the name needs the room; members are listed when expanded */}
        <span className="hidden min-[400px]:flex">
          <AvatarStack people={members} />
        </span>
        <ChevronDownIcon className={cn("h-4 w-4 shrink-0 text-muted transition-transform", showMembers && "rotate-180")} />
      </button>

      {showMembers && (
        <div className="animate-fade-in border-t border-line">
          <ul className="divide-y divide-line">
            {members.map((member) => {
              const { id: memberId, name: memberName, email } = member
              const isMemberOwner = email === ownerEmail
              return (
              <li key={memberId} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={memberName} email={email} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{memberName || email}</p>
                  {memberName && email && <p className="truncate text-xs text-muted">{email}</p>}
                </div>
                {member.isChild && <Badge>Kid</Badge>}
                {isMemberOwner && <Badge>Owner</Badge>}
                {/* Kids are removed from their own page (Kids), by their parents or the owner */}
                {isOwner && !isMemberOwner && !member.isChild && (
                  <IconButton
                    label={`Remove ${memberName || email}`}
                    onClick={() => setRemoving(member)}
                    className="-my-2 -mr-2 hover:text-danger"
                  >
                    <Cross2Icon className="h-4 w-4" />
                  </IconButton>
                )}
              </li>
              )
            })}
          </ul>
          {isOwner && <HouseholdInvites householdId={id} pending={pendingInvitations ?? []} />}
          <div className="flex items-center gap-3 border-t border-line px-4 py-3">
            <BellIcon className="h-4 w-4 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Your reminders</p>
              <p className="text-xs text-muted">
                {remindersMuted
                  ? "Muted: no reminders or overdue notices for tasks here"
                  : "Reminders and overdue notices for tasks here"}
              </p>
            </div>
            <Button variant="secondary" size="sm" loading={muting} onClick={toggleMuted}>
              {remindersMuted ? "Unmute" : "Mute"}
            </Button>
          </div>
          <div className="flex items-center gap-3 border-t border-line px-4 py-3">
            <PauseIcon className="h-4 w-4 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Going away?</p>
              <p className="text-xs text-muted">Pause tasks while you're away, so nothing piles up as overdue</p>
            </div>
            <Button variant="secondary" size="sm" onClick={togglePause}>Pause</Button>
          </div>
          <div className="flex flex-col gap-2 border-t border-line p-4 sm:flex-row">
            {!isCurrent && (
              <Button variant="secondary" size="sm" block loading={loading} onClick={switchHere}>
                Make this my current household
              </Button>
            )}
            {isOwner && (
            <Button
              variant="danger-ghost"
              size="sm"
              block
              icon={<TrashIcon />}
              onClick={toggleDelete}
            >
              Delete household
            </Button>
            )}
            <Button variant="danger-ghost" size="sm" block icon={<ExitIcon />} onClick={toggleLeave}>
              Leave household
            </Button>
          </div>
        </div>
      )}

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete household?">
        <DeleteHouseholdForm id={id} name={name} memberCount={members.length} />
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.name || removing?.email}?`}>
        {removing && <RemoveMemberForm householdId={id} householdName={name} member={removing} />}
      </Modal>
      <Modal open={pauseOpen} onClose={() => setPauseOpen(false)} title="Going away" description="Tasks due while you're away move to when you're back.">
        {pauseOpen && <PauseForm householdId={id} who="household" />}
      </Modal>
      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title={`Leave ${name}?`}>
        <LeaveHouseholdForm
          id={id}
          name={name}
          isOwner={isOwner}
          privateTaskCount={myPrivateTaskCount}
          // Kids can't take over a household, and don't keep it going without a grown-up
          otherMembers={members.filter((member) => member.id !== currentUser?.id && !member.isChild)}
        />
      </Modal>
    </Card>
  )
}

export default HouseholdItem
