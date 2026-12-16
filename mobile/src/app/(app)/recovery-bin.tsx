import { useMutation, useQuery } from "@apollo/client/react"
import { RESTORE_REFETCH } from "@/components/recoveryBin/useRestore"
import { useState } from "react"
import { Text, View } from "react-native"
import {
  PurgeLeftoverDocument, PurgeTimelineItemDocument, RecoveryBinDocument, type RecoveryBinQuery,
  RestoreLeftoverDocument, RestoreTimelineItemDocument,
} from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import FormActions from "@/components/forms/FormActions"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import { useModal } from "@/components/modal/modalContext"
import { toast } from "@/components/toast/toast"
import Button, { IconButton } from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import Icon, { type IconName } from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { relativeDay, shortDate, toDate } from "@/utils/dateUtils"

// Restoring puts it back in its list; both change what the bin holds
// Restoring puts it back in its list

type Kind = "task" | "leftover"

type EntryProps = {
  kind: Kind
  name: string
  detail?: string
  deletedAt?: string | null
  restoring: boolean
  onRestore: () => Promise<unknown>
  purging: boolean
  onPurge: () => Promise<unknown>
}

const PurgeConfirmation = ({ kind, name, purging, onPurge }: Pick<EntryProps, "kind" | "name" | "purging" | "onPurge">) => {
  const styles = useStyles()
  const { close } = useModal()
  const purge = () =>
    onPurge()
      .then(() => {
        close()
        toast.success(`Deleted “${name}” for good`)
      })
      .catch(() => toast.error(`Couldn't delete that ${kind}`))

  return (
    <View style={styles.confirm}>
      <Text style={styles.confirmText}>
        <Text style={styles.strong}>“{name}”</Text> will be gone for everyone in your household. This can&apos;t be undone.
      </Text>
      <FormActions submitLabel="Delete forever" variant="danger" submitting={purging} onSubmit={purge} />
    </View>
  )
}

const Entry = ({ kind, name, detail, deletedAt, restoring, onRestore, purging, onPurge }: EntryProps) => {
  const styles = useStyles()
  const [purgeOpen, setPurgeOpen] = useState(false)
  const deleted = toDate(deletedAt)
  const restore = () =>
    onRestore()
      .then(() => toast.success(`Restored “${name}”`))
      .catch(() => toast.error(`Couldn't restore that ${kind}`))

  return (
    <Card style={styles.entry}>
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.detail} numberOfLines={1}>
          {[deleted && `Deleted ${relativeDay(deleted)}`, detail].filter(Boolean).join(" · ")}
        </Text>
      </View>
      <Button variant="secondary" size="sm" icon="Reset" loading={restoring} onPress={restore}>Restore</Button>
      <IconButton icon="Trash" label={`Delete ${name} forever`} onPress={() => setPurgeOpen(true)} />
      <Modal open={purgeOpen} onClose={() => setPurgeOpen(false)} title={`Delete ${kind} forever?`}>
        <PurgeConfirmation kind={kind} name={name} purging={purging} onPurge={onPurge} />
      </Modal>
    </Card>
  )
}

const Section = ({ icon, title, children }: { icon: IconName, title: string, children: React.ReactNode }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View>
      <View style={styles.sectionHeading}>
        <Icon name={icon} size={16} color={colors.muted} />
        <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      </View>
      <View style={styles.entries}>{children}</View>
    </View>
  )
}

type DeletedTask = RecoveryBinQuery["deletedTimelineItems"][number]
type DeletedLeftover = RecoveryBinQuery["deletedLeftovers"][number]

const TaskEntry = ({ id, title, repeatLabel, deletedAt }: DeletedTask) => {
  const [restore, { loading: restoring }] = useMutation(RestoreTimelineItemDocument, { variables: { id }, refetchQueries: RESTORE_REFETCH })
  const [purge, { loading: purging }] = useMutation(PurgeTimelineItemDocument, { variables: { id }, refetchQueries: ["recoveryBin"] })
  return (
    <Entry kind="task" name={title} detail={repeatLabel ?? undefined} deletedAt={deletedAt}
      restoring={restoring} onRestore={restore} purging={purging} onPurge={purge} />
  )
}

const LeftoverEntry = ({ id, name, trashBy, deletedAt }: DeletedLeftover) => {
  const [restore, { loading: restoring }] = useMutation(RestoreLeftoverDocument, { variables: { id }, refetchQueries: RESTORE_REFETCH })
  const [purge, { loading: purging }] = useMutation(PurgeLeftoverDocument, { variables: { id }, refetchQueries: ["recoveryBin"] })
  const trash = toDate(trashBy)
  return (
    <Entry kind="leftover" name={name} detail={trash ? `Toss by ${shortDate(trash)}` : undefined} deletedAt={deletedAt}
      restoring={restoring} onRestore={restore} purging={purging} onPurge={purge} />
  )
}

export default function RecoveryBinScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry
  const householdId = currentUser?.householdId
  const { data, loading, refetch } = useQuery(RecoveryBinDocument, {
    variables: { householdId },
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })

  if ((loading || !currentUser) && !data) return <Page><SkeletonList /></Page>

  const tasks = data?.deletedTimelineItems ?? []
  const leftovers = data?.deletedLeftovers ?? []

  if (!tasks.length && !leftovers.length) {
    return (
      <Page onRefresh={refetch}>
        <EmptyState
          icon="CounterClockwiseClock"
          title="Nothing in the bin"
          description="Deleted tasks and leftovers wait here for 30 days, so you can bring them back if you change your mind."
        />
      </Page>
    )
  }

  return (
    <Page gap={32} onRefresh={refetch}>
      {/* RecoveryBin::KEEP_FOR on the server; a daily job clears out older ones */}
      <Text style={styles.note}>Items are deleted for good 30 days after they land here.</Text>
      {tasks.length > 0 && (
        <Section icon="Loop" title="Tasks">{tasks.map((task) => <TaskEntry key={task.id} {...task} />)}</Section>
      )}
      {leftovers.length > 0 && (
        <Section icon="Cookie" title="Leftovers">{leftovers.map((leftover) => <LeftoverEntry key={leftover.id} {...leftover} />)}</Section>
      )}
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  note: { ...text.sm, color: colors.muted, marginBottom: -12 },
  entry: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingRight: 8, paddingLeft: 16 },
  main: { flex: 1, minWidth: 0 },
  name: { ...text["15"], fontWeight: "500", color: colors.ink },
  detail: { ...text.sm, color: colors.muted, marginTop: 2 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle: { ...text.sm, fontWeight: "600", color: colors.muted },
  entries: { gap: 12 },
  confirm: { gap: 16 },
  confirmText: { ...text["15"], color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
}))
