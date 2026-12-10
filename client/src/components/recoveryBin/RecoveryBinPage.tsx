import { useMutation, useQuery } from "@apollo/client/react"
import { CookieIcon, CounterClockwiseClockIcon, LoopIcon, ResetIcon, TrashIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import { toast } from "react-toastify"
import {
  type RecoveryBinQuery,
  PurgeLeftoverDocument,
  PurgeTimelineItemDocument,
  RecoveryBinDocument,
  RestoreLeftoverDocument,
  RestoreTimelineItemDocument,
} from "src/__generated__/types"
import useToggle from "src/hooks/useToggle"
import { relativeDay, shortDate, toDate } from "src/utils/dateUtils"
import { useAuth } from "../auth/authContext"
import FormActions from "../forms/FormActions"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import { frequencyLabel } from "../timeline/timelineUtils"
import Button, { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import EmptyState from "../ui/EmptyState"
import { SkeletonList } from "../ui/Skeleton"
import { RESTORE_REFETCH } from "./useRestore"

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
  const { close } = useModal()

  const onSubmit = () =>
    onPurge()
      .then(() => {
        close()
        toast.success(`Deleted “${name}” for good`)
      })
      .catch(() => toast.error(`Couldn't delete that ${kind}`))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        <span className="font-medium text-ink">“{name}”</span> will be gone for everyone in your household.
        {" "}This can't be undone.
      </p>
      <FormActions submitLabel="Delete forever" variant="danger" submitting={purging} onSubmit={onSubmit} />
    </div>
  )
}

const Entry = ({ kind, name, detail, deletedAt, restoring, onRestore, purging, onPurge }: EntryProps) => {
  const [purgeOpen, togglePurge, setPurgeOpen] = useToggle()
  const deleted = toDate(deletedAt)

  const restore = () =>
    onRestore()
      .then(() => toast.success(`Restored “${name}”`))
      .catch(() => toast.error(`Couldn't restore that ${kind}`))

  return (
    <Card className="flex items-center gap-3 py-3 pr-2 pl-4">
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-medium">{name}</h3>
        <p className="mt-0.5 truncate text-sm text-muted">
          {deleted && <>Deleted {relativeDay(deleted)}</>}
          {deleted && detail && " · "}
          {detail}
        </p>
      </div>
      <Button variant="secondary" size="sm" icon={<ResetIcon />} loading={restoring} onClick={restore}>
        Restore
      </Button>
      <IconButton label={`Delete ${name} forever`} onClick={togglePurge} className="hover:bg-danger-soft hover:text-danger">
        <TrashIcon />
      </IconButton>

      <Modal open={purgeOpen} onClose={() => setPurgeOpen(false)} title={`Delete ${kind} forever?`}>
        <PurgeConfirmation kind={kind} name={name} purging={purging} onPurge={onPurge} />
      </Modal>
    </Card>
  )
}

const Section = ({ icon, title, children }: { icon: ReactNode, title: string, children: ReactNode }) => (
  <section>
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted [&>svg]:h-4 [&>svg]:w-4">
      {icon}
      {title}
    </h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
  </section>
)

type DeletedTask = RecoveryBinQuery["deletedTimelineItems"][number]
type DeletedLeftover = RecoveryBinQuery["deletedLeftovers"][number]

const TaskEntry = ({ id, title, frequencyValue, frequencyUnit, deletedAt }: DeletedTask) => {
  const [restore, { loading: restoring }] = useMutation(RestoreTimelineItemDocument, {
    variables: { id },
    refetchQueries: RESTORE_REFETCH,
  })
  const [purge, { loading: purging }] = useMutation(PurgeTimelineItemDocument, {
    variables: { id },
    refetchQueries: ["recoveryBin"],
  })

  return (
    <Entry
      kind="task"
      name={title}
      detail={frequencyLabel({ frequencyValue, frequencyUnit }) ?? undefined}
      deletedAt={deletedAt}
      restoring={restoring}
      onRestore={restore}
      purging={purging}
      onPurge={purge}
    />
  )
}

const LeftoverEntry = ({ id, name, trashBy, deletedAt }: DeletedLeftover) => {
  const [restore, { loading: restoring }] = useMutation(RestoreLeftoverDocument, {
    variables: { id },
    refetchQueries: RESTORE_REFETCH,
  })
  const [purge, { loading: purging }] = useMutation(PurgeLeftoverDocument, {
    variables: { id },
    refetchQueries: ["recoveryBin"],
  })
  const trash = toDate(trashBy)

  return (
    <Entry
      kind="leftover"
      name={name}
      detail={trash ? `Toss by ${shortDate(trash)}` : undefined}
      deletedAt={deletedAt}
      restoring={restoring}
      onRestore={restore}
      purging={purging}
      onPurge={purge}
    />
  )
}

const RecoveryBinPage = () => {
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry (see LeftoversPage)
  const householdId = currentUser?.householdId
  const { data, loading } = useQuery(RecoveryBinDocument, {
    variables: { householdId },
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })

  if ((loading || !currentUser) && !data) return <SkeletonList />

  const tasks = data?.deletedTimelineItems ?? []
  const leftovers = data?.deletedLeftovers ?? []

  if (!tasks.length && !leftovers.length) {
    return (
      <EmptyState
        icon={<CounterClockwiseClockIcon />}
        title="Nothing in the bin"
        description="Deleted tasks and leftovers wait here for 30 days, so you can bring them back if you change your mind."
      />
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {/* RecoveryBin::KEEP_FOR on the server; a daily job clears out older ones */}
      <p className="-mb-3 text-sm text-muted">Items are deleted for good 30 days after they land here.</p>
      {tasks.length > 0 && (
        <Section icon={<LoopIcon />} title="Tasks">
          {tasks.map((task) => <TaskEntry key={task.id} {...task} />)}
        </Section>
      )}
      {leftovers.length > 0 && (
        <Section icon={<CookieIcon />} title="Leftovers">
          {leftovers.map((leftover) => <LeftoverEntry key={leftover.id} {...leftover} />)}
        </Section>
      )}
    </div>
  )
}

export default RecoveryBinPage
