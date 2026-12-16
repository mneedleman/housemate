import { useQuery } from "@apollo/client/react"
import { Text, View } from "react-native"
import { TimelineItemsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import Page from "@/components/layout/Page"
import Item from "@/components/timeline/Item"
import { byDueDate, statusOf, type TimelineStatus } from "@/components/timeline/timelineUtils"
import EmptyState from "@/components/ui/EmptyState"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text } from "@/lib/theme"

const SECTIONS: { status: TimelineStatus, label: string }[] = [
  { status: "overdue", label: "Overdue" },
  { status: "soon", label: "Due soon" },
  { status: "later", label: "Upcoming" },
  { status: "unscheduled", label: "Not scheduled" },
]

export default function TimelineScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  // The current household, by id, so each household has its own cache entry
  const householdId = currentUser?.householdId
  const { data, loading, refetch } = useQuery(TimelineItemsDocument, {
    variables: householdId ? { householdIds: [householdId] } : {},
    skip: !currentUser,
    // Show what's cached at once, but refresh it: housemates change items too
    fetchPolicy: "cache-and-network",
  })

  if ((loading || !currentUser) && !data) return <Page><SkeletonList /></Page>

  const items = [...(data?.timelineItems ?? [])].sort(byDueDate)

  if (!items.length) {
    return (
      <Page onRefresh={refetch}>
        <EmptyState
          icon="Loop"
          title="No tasks yet"
          description="Add the chores that keep coming back — trash, laundry, watering plants — and see what's due at a glance."
        />
      </Page>
    )
  }

  return (
    <Page gap={32} onRefresh={refetch}>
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
              {group.map((item) => <Item key={item.id} {...item} />)}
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
}))
