import { useQuery } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { TimelineItemsDocument } from "@/__generated__/types"
import { useCreate } from "@/components/layout/createContext"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import RemindersPrompt from "@/components/notifications/RemindersPrompt"
import PauseBanner from "@/components/pauses/PauseBanner"
import SuggestionCard from "@/components/suggestions/SuggestionCard"
import HouseholdFilter from "@/components/timeline/HouseholdFilter"
import Item from "@/components/timeline/Item"
import AddTemplatesForm from "@/components/timeline/templates/AddTemplatesForm"
import { byDueDate, statusOf, type TimelineStatus } from "@/components/timeline/timelineUtils"
import { ALL_HOUSEHOLDS, useHouseholdSelection } from "@/components/timeline/useHouseholdSelection"
import Button from "@/components/ui/Button"
import EmptyState from "@/components/ui/EmptyState"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text } from "@/lib/theme"

const SECTIONS: { status: TimelineStatus, label: string }[] = [
  { status: "overdue", label: "Overdue" },
  { status: "today", label: "Due today" },
  { status: "soon", label: "Due soon" },
  { status: "later", label: "Upcoming" },
  { status: "unscheduled", label: "Not scheduled" },
]

export default function TimelineScreen() {
  const styles = useStyles()
  const selection = useHouseholdSelection()
  const { data, loading, refetch } = useQuery(TimelineItemsDocument, {
    variables: selection.variables,
    skip: !selection.variables,
    // Show what's cached at once, but refresh it: housemates change items too
    fetchPolicy: "cache-and-network",
  })
  const { openCreate } = useCreate()
  const [pickingTemplates, setPickingTemplates] = useState(false)
  const showingAll = selection.value === ALL_HOUSEHOLDS

  const filter = <HouseholdFilter {...selection} />

  if ((loading || !selection.variables) && !data) return <Page>{filter}<SkeletonList /></Page>

  const items = [...(data?.timelineItems ?? [])].sort(byDueDate)

  if (!items.length) {
    // New tasks go into the current household, so only offer "New task" when viewing it
    const canAdd = selection.isCurrent || !selection.value
    return (
      <Page gap={24} onRefresh={refetch}>
        {filter}
        <PauseBanner />
        <SuggestionCard />
        {canAdd ? (
          <EmptyState
            icon="Loop"
            title="No tasks yet"
            description="Add the chores that keep coming back — trash, laundry, watering plants — and see what's due at a glance."
            action={(
              <View style={styles.emptyActions}>
                <Button icon="Checkbox" onPress={() => setPickingTemplates(true)}>Pick common tasks</Button>
                <Button variant="secondary" icon="Plus" onPress={openCreate}>New task</Button>
              </View>
            )}
          />
        ) : (
          <EmptyState
            icon="Loop"
            title={showingAll ? "No tasks in any household" : `No tasks in ${selection.selected?.name ?? "this household"}`}
            description="Tasks you add go into your current household."
          />
        )}
        <Modal open={pickingTemplates} onClose={() => setPickingTemplates(false)} title="Pick common tasks"
          description="Choose the ones your household needs. Each comes with a sensible repeat.">
          {/* Unmounted when closed, so it starts with nothing chosen each time */}
          {pickingTemplates && <AddTemplatesForm />}
        </Modal>
      </Page>
    )
  }

  return (
    <Page gap={32} onRefresh={refetch}>
      {filter}
      <PauseBanner />
      <SuggestionCard />
      <RemindersPrompt taskCount={items.length} />
      {SECTIONS.map(({ status, label }) => {
        const group = items.filter((item) => statusOf(item) === status)
        if (!group.length) return null
        return (
          <View key={status}>
            <View style={styles.heading}>
              <Text style={styles.label} accessibilityRole="header">{label}</Text>
              <View style={styles.count}><Text style={styles.countText}>{group.length}</Text></View>
            </View>
            <View style={styles.list}>
              {group.map((item) => <Item key={item.id} {...item} showHousehold={showingAll} />)}
            </View>
          </View>
        )
      })}
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  heading: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  label: { ...text.sm, fontWeight: "500", color: colors.muted },
  count: { borderRadius: 999, backgroundColor: colors.raised, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { ...text.xs, color: colors.muted },
  list: { gap: 12 },
  emptyActions: { gap: 12, alignSelf: "stretch" },
}))
