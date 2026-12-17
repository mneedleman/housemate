import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { type HouseholdsQuery, SetHouseholdDocument, SetHouseholdRemindersMutedDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import Modal from "../modal/Modal"
import PauseForm from "../pauses/PauseForm"
import { toast } from "../toast/toast"
import Avatar from "../ui/Avatar"
import Badge from "../ui/Badge"
import Button, { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import Icon from "../ui/Icon"
import DeleteHouseholdForm from "./DeleteHouseholdForm"
import HouseholdInvites from "./HouseholdInvites"
import LeaveHouseholdForm from "./LeaveHouseholdForm"
import RemoveMemberForm from "./RemoveMemberForm"

type Member = { id: string, name?: string | null, email: string, isChild?: boolean }

type Props = NonNullable<HouseholdsQuery["households"]>[number]

/** Up to four overlapping avatars, then "+n" */
const AvatarStack = ({ people }: { people: Member[] }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const shown = people.slice(0, 4)
  return (
    <View style={styles.stack}>
      {shown.map((person, index) => (
        <View key={person.id} style={index > 0 && styles.overlap}>
          <Avatar name={person.name} email={person.email} size="sm" ring={colors.surface} />
        </View>
      ))}
      {people.length > shown.length && <Text style={styles.more}>+{people.length - shown.length}</Text>}
    </View>
  )
}

/** A household, as on the web: tap to see members, invites, your reminders and what you can do with it */
const HouseholdItem = ({ id, name, users, isOwner, owner, pendingInvitations, myPrivateTaskCount, remindersMuted }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [showMembers, setShowMembers] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [pauseOpen, setPauseOpen] = useState(false)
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
  const ownerEmail = owner?.email

  const toggleMuted = () =>
    setMuted({ variables: { id, muted: !remindersMuted } })
      .then(() => toast.success(remindersMuted ? `Reminders are back on for ${name}` : `You won't get reminders for ${name}`))
      .catch(() => toast.error("Couldn't change reminders for this household"))

  const switchHere = () =>
    setHousehold()
      .then(() => toast.success(`Switched to ${name}`))
      .catch(() => toast.error("Couldn't switch households"))

  return (
    <Card style={[styles.card, isCurrent && styles.current]}>
      <Pressable style={styles.header} onPress={() => setShowMembers((open) => !open)}
        accessibilityRole="button" accessibilityState={{ expanded: showMembers }}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {isCurrent && <Badge tone="accent" icon="Check">Current</Badge>}
            {remindersMuted && <Badge>Muted</Badge>}
          </View>
          <Text style={styles.muted}>
            {members.length} {members.length === 1 ? "member" : "members"}
            {!!pendingInvitations?.length && ` · ${pendingInvitations.length} invited`}
          </Text>
        </View>
        <AvatarStack people={members} />
        <View style={showMembers && styles.flipped}><Icon name="ChevronDown" size={16} color={colors.muted} /></View>
      </Pressable>

      {showMembers && (
        <View style={styles.divider}>
          {members.map((member, index) => {
            const isMemberOwner = member.email === ownerEmail
            return (
              <View key={member.id} style={[styles.member, index > 0 && styles.divider]}>
                <Avatar name={member.name} email={member.email} size="sm" />
                <View style={styles.flex}>
                  <Text style={styles.memberName} numberOfLines={1}>{member.name || member.email}</Text>
                  {!!member.name && !!member.email && <Text style={styles.small} numberOfLines={1}>{member.email}</Text>}
                </View>
                {member.isChild && <Badge>Kid</Badge>}
                {isMemberOwner && <Badge>Owner</Badge>}
                {/* Kids are removed from their own page (Kids), by their parents or the owner */}
                {isOwner && !isMemberOwner && !member.isChild && (
                  <IconButton icon="Cross2" size={16} label={`Remove ${member.name || member.email}`} onPress={() => setRemoving(member)}
                    style={styles.removeButton} />
                )}
              </View>
            )
          })}
          {isOwner && <HouseholdInvites householdId={id} pending={pendingInvitations ?? []} />}
          <View style={[styles.setting, styles.divider]}>
            <Icon name="Bell" size={16} color={colors.muted} />
            <View style={styles.flex}>
              <Text style={styles.memberName}>Your reminders</Text>
              <Text style={styles.small}>
                {remindersMuted ? "Muted: no reminders or overdue notices for tasks here" : "Reminders and overdue notices for tasks here"}
              </Text>
            </View>
            <Button variant="secondary" size="sm" loading={muting} onPress={toggleMuted}>{remindersMuted ? "Unmute" : "Mute"}</Button>
          </View>
          <View style={[styles.setting, styles.divider]}>
            <Icon name="Pause" size={16} color={colors.muted} />
            <View style={styles.flex}>
              <Text style={styles.memberName}>Going away?</Text>
              <Text style={styles.small}>Pause tasks while you&apos;re away, so nothing piles up as overdue</Text>
            </View>
            <Button variant="secondary" size="sm" onPress={() => setPauseOpen(true)}>Pause</Button>
          </View>
          <View style={[styles.actions, styles.divider]}>
            {!isCurrent && (
              <Button variant="secondary" size="sm" block loading={loading} onPress={switchHere}>Make this my current household</Button>
            )}
            {isOwner && (
              <Button variant="danger-ghost" size="sm" block icon="Trash" onPress={() => setDeleteOpen(true)}>Delete household</Button>
            )}
            <Button variant="danger-ghost" size="sm" block icon="Exit" onPress={() => setLeaveOpen(true)}>Leave household</Button>
          </View>
        </View>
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
        <LeaveHouseholdForm id={id} name={name} isOwner={isOwner} privateTaskCount={myPrivateTaskCount}
          // Kids can't take over a household, and don't keep it going without a grown-up
          otherMembers={members.filter((member) => member.id !== currentUser?.id && !member.isChild)} />
      </Modal>
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { overflow: "hidden" },
  current: { borderColor: withAlpha(colors.accent, 0.4) },
  header: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  flex: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  name: { ...text["15"], fontWeight: "500", color: colors.ink, flexShrink: 1 },
  muted: { ...text.sm, color: colors.muted, marginTop: 2 },
  flipped: { transform: [{ rotate: "180deg" }] },
  stack: { flexDirection: "row", alignItems: "center" },
  overlap: { marginLeft: -8 },
  more: { ...text.xs, color: colors.muted, marginLeft: 4 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  member: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  memberName: { ...text.sm, fontWeight: "500", color: colors.ink },
  small: { ...text.xs, color: colors.muted },
  removeButton: { marginVertical: -8, marginRight: -8 },
  setting: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  actions: { gap: 8, padding: 16 },
}))

export default HouseholdItem
