import { useMutation, useQuery } from "@apollo/client/react"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { ChildDocument, ChildTasksDocument, EditChildDocument, HouseholdsDocument, RemoveChildDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import useFeature from "@/hooks/useFeature"
import AllowanceCard from "@/components/kids/AllowanceCard"
import CustodyForm from "@/components/kids/CustodyForm"
import EditKidForm from "@/components/kids/EditKidForm"
import KidCareSections, { KidHeader } from "@/components/kids/KidCareSections"
import { kidCareText } from "@/components/kids/kidCareText"
import { fromKidRows, KID_LISTS, type KidListKey, toKidRows } from "@/components/kids/kidLists"
import { errorText, kidName } from "@/components/kids/kidUtils"
import ParentsSection from "@/components/kids/ParentsSection"
import ShareKidCode from "@/components/kids/ShareKidCode"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import { useModal } from "@/components/modal/modalContext"
import { CareListForm } from "@/components/pets/EditCareListForm"
import { Section } from "@/components/pets/PetSections"
import Item from "@/components/timeline/Item"
import { byDueDate } from "@/components/timeline/timelineUtils"
import { toast } from "@/components/toast/toast"
import Button from "@/components/ui/Button"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { shareText } from "@/utils/share"

type RemoveProps = { id: string, name: string, householdId: string, householdName: string, householdCount: number }

const RemoveKidForm = ({ id, name, householdId, householdName, householdCount }: RemoveProps) => {
  const styles = useStyles()
  const { close } = useModal()
  const router = useRouter()
  const [removeChild, { loading }] = useMutation(RemoveChildDocument, { refetchQueries: ["children", "households", "timelineItems"] })

  const remove = () =>
    removeChild({ variables: { id, householdId } })
      .then(() => {
        close()
        router.replace("/kids")
        toast.success(`${name} removed from ${householdName}`)
      })
      .catch((error) => toast.error(errorText(error, `Couldn't remove ${name}`)))

  return (
    <View style={styles.confirm}>
      <Text style={styles.muted}>
        {householdCount > 1
          ? "They'll stay in their other home. Their tasks here are unassigned; what they've done stays in each task's history."
          : "Their profile and care info will be deleted. Their tasks are unassigned; what they've done stays in each task's history. This can't be undone."}
      </Text>
      <View style={styles.confirmActions}>
        <Button variant="secondary" style={styles.flex} onPress={close}>Cancel</Button>
        <Button variant="danger" style={styles.flex} loading={loading} onPress={remove}>Remove</Button>
      </View>
    </View>
  )
}

type Editing = KidListKey | "details" | "custody" | "share" | "remove" | null

export default function KidScreen() {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  const { id = "" } = useLocalSearchParams<{ id: string }>()
  const { currentUser } = useAuth()
  const householdId = currentUser?.householdId ?? undefined
  const { data, loading, error, refetch } = useQuery(ChildDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: tasksData, refetch: refetchTasks } = useQuery(ChildTasksDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: householdsData } = useQuery(HouseholdsDocument)
  const [editChild] = useMutation(EditChildDocument)
  const [editing, setEditing] = useState<Editing>(null)
  const [showAllTasks, setShowAllTasks] = useState(false)
  // Paid for. Their code can still be made: it's the home they're added to that needs it
  const canSetCustody = useFeature("two_homes")
  const close = () => setEditing(null)

  const kid = data?.child
  if (!kid || !householdId) {
    if (loading) return <Page><SkeletonList count={3} /></Page>
    // Not found: removed by a housemate, or not in this household
    if (error || data || !householdId) return <Redirect href="/kids" />
    return null
  }

  const household = householdsData?.households?.find((h) => h.id === householdId)
  const householdName = household?.name ?? "this household"
  const canRemove = kid.isMine || !!household?.isOwner
  const listKey = editing && editing in KID_LISTS ? (editing as KidListKey) : null
  const list = listKey ? KID_LISTS[listKey] : null
  const tasks = [...(tasksData?.childTasks ?? [])].sort(byDueDate)
  const shownTasks = showAllTasks ? tasks : tasks.slice(0, 3)

  return (
    <Page gap={16} onRefresh={() => Promise.all([refetch(), refetchTasks()])}>
      <View style={styles.top}>
        <Pressable accessibilityRole="link" onPress={() => (router.canGoBack() ? router.back() : router.replace("/kids"))}
          style={styles.back} hitSlop={8}>
          {({ pressed }) => (
            <>
              <Icon name="ArrowLeft" size={15} color={pressed ? colors.ink : colors.muted} />
              <Text style={[styles.backText, pressed && { color: colors.ink }]}>All kids</Text>
            </>
          )}
        </Pressable>
        {/* For a babysitter or relative who isn't on No Butler */}
        <Button variant="secondary" size="sm" icon="Share2"
          onPress={() => shareText({ title: `Looking after ${kid.name}`, text: kidCareText(kid) })}>
          Share care info
        </Button>
      </View>

      <KidHeader kid={kid}>
        <View style={styles.headerActions}>
          {kid.isMine && <Button variant="secondary" size="sm" icon="Pencil1" onPress={() => setEditing("details")}>Edit</Button>}
          <Button size="sm" icon="Enter" style={styles.flex} onPress={() => router.push(`/kid/${kid.id}`)}>
            Open {kidName(kid.name)}&apos;s tasks
          </Button>
        </View>
      </KidHeader>

      <Section icon="Calendar" title={`${kidName(kid.name)}'s tasks`}>
        {tasks.length ? (
          <View style={styles.tasks}>
            {shownTasks.map((item) => <Item key={item.id} {...item} />)}
            {tasks.length > 3 && (
              <Button variant="ghost" size="sm" onPress={() => setShowAllTasks((all) => !all)}>
                {showAllTasks ? "Show fewer" : `Show all ${tasks.length}`}
              </Button>
            )}
          </View>
        ) : (
          <Text style={styles.empty}>Nothing assigned yet. Assign them a task, or add them to a rotation, from the timeline.</Text>
        )}
      </Section>

      <AllowanceCard kid={kid} householdId={householdId} />

      <Section icon="Home" title="Another home" onEdit={kid.isMine && canSetCustody ? () => setEditing("custody") : undefined}>
        <View style={styles.custody}>
          <Text style={styles.strong}>{kid.custody ? `At ${householdName}: ${kid.custody.label}` : `Always at ${householdName}`}</Text>
          <Text style={styles.muted}>
            {kid.custody
              ? `${kid.hereToday ? "Here today." : "At their other home today."} Their tasks here are only due on days they're here.`
              : canSetCustody
                ? "If they split their time between homes, set when they're here so their tasks fit around it."
                : "Setting when they're here, so their tasks fit around it, is part of No Butler Plus."}
          </Text>
        </View>
        {kid.isMine && (
          <View style={styles.sectionFoot}>
            <Button variant="secondary" size="sm" icon="Share1" onPress={() => setEditing("share")}>
              {kid.householdCount > 1 ? "Add to another home" : "Add to their other home"}
            </Button>
          </View>
        )}
      </Section>

      <ParentsSection kid={kid} householdId={householdId} />

      <KidCareSections kid={kid} onEdit={kid.isMine ? setEditing : undefined} />

      {canRemove && (
        <View style={styles.removeRow}>
          <Button variant="danger-ghost" size="sm" icon="Trash" onPress={() => setEditing("remove")}>
            Remove {kid.name} from {householdName}
          </Button>
        </View>
      )}

      <Modal open={editing === "details"} onClose={close} title={`Edit ${kid.name}`}>
        {editing === "details" && <EditKidForm kid={kid} householdId={householdId} />}
      </Modal>
      <Modal open={!!list} onClose={close} title={list?.title} description={list?.description}>
        {listKey && list && (
          <CareListForm
            columns={list.fields}
            addLabel={list.addLabel}
            existing={toKidRows(kid, listKey)}
            save={(rows) => editChild({ variables: { id: kid.id, householdId, [listKey]: fromKidRows(listKey, rows) } })}
          />
        )}
      </Modal>
      <Modal open={editing === "custody"} onClose={close} title="Another home" description="For a kid who splits their time between homes.">
        {editing === "custody" && <CustodyForm kid={kid} householdId={householdId} householdName={householdName} />}
      </Modal>
      <Modal open={editing === "share"} onClose={close} title={`Add ${kid.name} to another home`}>
        {editing === "share" && <ShareKidCode id={kid.id} name={kid.name} />}
      </Modal>
      <Modal open={editing === "remove"} onClose={close} title={`Remove ${kid.name}?`}>
        <RemoveKidForm id={kid.id} name={kid.name} householdId={householdId} householdName={householdName} householdCount={kid.householdCount} />
      </Modal>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { ...text.sm, fontWeight: "500", color: colors.muted },
  headerActions: { flexDirection: "row", gap: 8 },
  tasks: { gap: 8, padding: 12 },
  empty: { ...text.sm, color: colors.muted, padding: 16 },
  custody: { gap: 4, paddingHorizontal: 16, paddingVertical: 12 },
  sectionFoot: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 16, paddingVertical: 12, alignItems: "flex-start" },
  strong: { ...text.sm, fontWeight: "500", color: colors.ink },
  removeRow: { alignItems: "flex-end" },
  confirm: { gap: 16 },
  confirmActions: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  muted: { ...text.sm, color: colors.muted },
}))
