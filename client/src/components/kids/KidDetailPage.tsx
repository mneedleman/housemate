import { useMutation, useQuery } from "@apollo/client/react"
import { ArrowLeftIcon, CalendarIcon, EnterIcon, HomeIcon, Pencil1Icon, Share1Icon, Share2Icon, TrashIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router"
import { toast } from "react-toastify"
import { ChildDocument, ChildTasksDocument, EditChildDocument, HouseholdsDocument, RemoveChildDocument } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import useToggle from "src/hooks/useToggle"
import { shareText } from "src/utils/share"
import { useAuth } from "../auth/authContext"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import { CareListForm } from "../pets/EditCareListForm"
import { Section } from "../pets/PetSections"
import Item from "../timeline/Item"
import { byDueDate } from "../timeline/timelineUtils"
import Button from "../ui/Button"
import { SkeletonList } from "../ui/Skeleton"
import AllowanceCard from "./AllowanceCard"
import CustodyForm from "./CustodyForm"
import EditKidForm from "./EditKidForm"
import KidCareSections, { KidHeader } from "./KidCareSections"
import { kidCareText } from "./kidCareText"
import { KID_LISTS, type KidListKey, fromKidRows, toKidRows } from "./kidLists"
import { kidName } from "./kidUtils"
import ParentsSection from "./ParentsSection"
import ShareKidCode from "./ShareKidCode"

const RemoveKidForm = ({ id, name, householdId, householdName, householdCount }: {
  id: string, name: string, householdId: string, householdName: string, householdCount: number
}) => {
  const { close } = useModal()
  const navigate = useNavigate()
  const [removeChild, { loading }] = useMutation(RemoveChildDocument, { refetchQueries: ["children", "households", "timelineItems"] })

  const remove = () =>
    removeChild({ variables: { id, householdId } })
      .then(() => {
        close()
        navigate("/kids", { replace: true })
        toast.success(`${name} removed from ${householdName}`)
      })
      .catch((error: Error) => toast.error(error.message || `Couldn't remove ${name}`))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {householdCount > 1
          ? `They'll stay in their other home. Their tasks here are unassigned; what they've done stays in each task's history.`
          : `Their profile and care info will be deleted. Their tasks are unassigned; what they've done stays in each task's history. This can't be undone.`}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <Button variant="danger" loading={loading} onClick={remove}>Remove</Button>
      </div>
    </div>
  )
}

const KidDetailPage = () => {
  const { id = "" } = useParams()
  const { currentUser } = useAuth()
  const householdId = currentUser?.householdId ?? undefined
  const { data, loading, error } = useQuery(ChildDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: tasksData } = useQuery(ChildTasksDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: householdsData } = useQuery(HouseholdsDocument)
  const [editChild] = useMutation(EditChildDocument)
  const [editing, setEditing] = useState<KidListKey | "details" | "custody" | "share" | "remove" | null>(null)
  const [showAllTasks, toggleShowAllTasks] = useToggle()
  // Paid for. Their code can still be made: it's the home they're added to that needs it
  const canSetCustody = useFeature("two_homes")
  const close = () => setEditing(null)

  const kid = data?.child
  if (!kid || !householdId) {
    if (loading) return <SkeletonList count={3} />
    // Not found: removed by a housemate, or not in this household
    if (error || !householdId) return <Navigate to="/kids" replace />
    return null
  }

  const household = householdsData?.households?.find((h) => h.id === householdId)
  const householdName = household?.name ?? "this household"
  const canRemove = kid.isMine || !!household?.isOwner
  const list = editing && editing in KID_LISTS ? KID_LISTS[editing as KidListKey] : null
  const tasks = [...(tasksData?.childTasks ?? [])].sort(byDueDate)
  const shownTasks = showAllTasks ? tasks : tasks.slice(0, 3)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Link to="/kids" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
          <ArrowLeftIcon /> All kids
        </Link>
        {/* For a babysitter or relative who isn't on No Butler */}
        <Button
          variant="secondary"
          size="sm"
          icon={<Share2Icon />}
          onClick={() => shareText({ title: `Looking after ${kid.name}`, text: kidCareText(kid), copied: `${kid.name}'s care info copied` })}
        >
          Share care info
        </Button>
      </div>

      <KidHeader kid={kid}>
        <div className="flex w-full gap-2 sm:w-auto">
          {kid.isMine && <Button variant="secondary" size="sm" icon={<Pencil1Icon />} onClick={() => setEditing("details")}>Edit</Button>}
          <Link
            to={`/kids/${kid.id}/tasks`}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-ink shadow-card hover:bg-accent-hover sm:flex-none"
          >
            <EnterIcon /> Open {kidName(kid.name)}'s tasks
          </Link>
        </div>
      </KidHeader>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section icon={<CalendarIcon />} title={`${kidName(kid.name)}'s tasks`}>
          {tasks.length ? (
            <div className="flex flex-col gap-2 p-3">
              {shownTasks.map((item) => <Item key={item.id} {...item} />)}
              {tasks.length > 3 && (
                <Button variant="ghost" size="sm" onClick={toggleShowAllTasks}>
                  {showAllTasks ? "Show fewer" : `Show all ${tasks.length}`}
                </Button>
              )}
            </div>
          ) : (
            <p className="px-4 py-4 text-sm text-muted">
              Nothing assigned yet. Assign them a task, or add them to a rotation, from the timeline.
            </p>
          )}
        </Section>
        <AllowanceCard kid={kid} householdId={householdId} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section icon={<HomeIcon />} title="Another home" onEdit={kid.isMine && canSetCustody ? () => setEditing("custody") : undefined}>
          <div className="space-y-1 px-4 py-3 text-sm">
            <p className="font-medium">{kid.custody ? `At ${householdName}: ${kid.custody.label}` : `Always at ${householdName}`}</p>
            <p className="text-muted">
              {kid.custody
                ? `${kid.hereToday ? "Here today." : "At their other home today."} Their tasks here are only due on days they're here.`
                : canSetCustody
                  ? "If they split their time between homes, set when they're here so their tasks fit around it."
                  : "Setting when they're here, so their tasks fit around it, is part of No Butler Plus."}
            </p>
          </div>
          {kid.isMine && (
            <div className="border-t border-line px-4 py-3">
              <Button variant="secondary" size="sm" icon={<Share1Icon />} onClick={() => setEditing("share")}>
                {kid.householdCount > 1 ? "Add to another home" : "Add to their other home"}
              </Button>
            </div>
          )}
        </Section>
        <ParentsSection kid={kid} householdId={householdId} />
      </div>

      <KidCareSections kid={kid} onEdit={kid.isMine ? setEditing : undefined} />

      {canRemove && (
        <div className="flex justify-end">
          <Button variant="danger-ghost" size="sm" icon={<TrashIcon />} onClick={() => setEditing("remove")}>
            Remove {kid.name} from {householdName}
          </Button>
        </div>
      )}

      <Modal open={editing === "details"} onClose={close} title={`Edit ${kid.name}`}>
        <EditKidForm kid={kid} householdId={householdId} />
      </Modal>
      <Modal open={!!list} onClose={close} title={list?.title} description={list?.description}>
        {list && (
          <CareListForm
            columns={list.fields}
            addLabel={list.addLabel}
            existing={toKidRows(kid, editing as KidListKey)}
            save={(rows) => editChild({ variables: { id: kid.id, householdId, [editing as KidListKey]: fromKidRows(editing as KidListKey, rows) } })}
          />
        )}
      </Modal>
      <Modal open={editing === "custody"} onClose={close} title="Another home" description="For a kid who splits their time between homes.">
        <CustodyForm kid={kid} householdId={householdId} householdName={householdName} />
      </Modal>
      <Modal open={editing === "share"} onClose={close} title={`Add ${kid.name} to another home`}>
        {editing === "share" && <ShareKidCode id={kid.id} name={kid.name} />}
      </Modal>
      <Modal open={editing === "remove"} onClose={close} title={`Remove ${kid.name}?`}>
        <RemoveKidForm id={kid.id} name={kid.name} householdId={householdId} householdName={householdName} householdCount={kid.householdCount} />
      </Modal>
    </div>
  )
}

export default KidDetailPage
