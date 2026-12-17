import { useQuery } from "@apollo/client/react"
import { type Href, useRouter } from "expo-router"
import type { ReactNode } from "react"
import { Pressable, Text, View } from "react-native"
import { HouseholdsDocument, LeftoversDocument, TimelineItemsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import ReviewList from "@/components/kids/ReviewList"
import Page from "@/components/layout/Page"
import LeftoverCard from "@/components/leftovers/LeftoverCard"
import Item from "@/components/timeline/Item"
import { byDueDate, statusOf } from "@/components/timeline/timelineUtils"
import Card from "@/components/ui/Card"
import Icon, { type IconName } from "@/components/ui/Icon"
import { Skeleton } from "@/components/ui/Skeleton"
import { makeStyles, text, tight, useTheme } from "@/lib/theme"
import { daysFromToday, toDate } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"

const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

type StatProps = {
  to: Href
  icon: IconName
  label: string
  value?: number | string
  hint?: string
  alert?: boolean
}

const Stat = ({ to, icon, label, value, hint, alert }: StatProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const router = useRouter()
  return (
    <Pressable style={styles.statCell} onPress={() => router.navigate(to)} accessibilityRole="link" accessibilityLabel={`${label}: ${value ?? "loading"}`}>
      {({ pressed }) => (
        <Card style={[styles.stat, pressed && styles.statPressed]}>
          <View style={styles.statIcon}>
            <Icon name={icon} size={16} color={colors.accentSoftInk} />
          </View>
          {value === undefined
            ? <View style={styles.statValueSkeleton}><Skeleton width={40} height={32} /></View>
            : <Text style={styles.statValue}>{value}</Text>}
          <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
          {hint && <Text style={[styles.statHint, alert && styles.alert]} numberOfLines={1}>{hint}</Text>}
        </Card>
      )}
    </Pressable>
  )
}

const Section = ({ title, to, children }: { title: string, to: Href, children: ReactNode }) => {
  const styles = useStyles()
  const router = useRouter()
  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
        <Pressable onPress={() => router.navigate(to)} hitSlop={8} accessibilityRole="link">
          {({ pressed }) => <Text style={[styles.seeAll, pressed && styles.underline]}>See all</Text>}
        </Pressable>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  )
}

const Quiet = ({ children }: { children: string }) => {
  const styles = useStyles()
  return <Card style={styles.quiet}><Text style={styles.quietText}>{children}</Text></Card>
}

// The dashboard, at "/" (the web has it at /dashboard, and sends "/" there)
export default function DashboardScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  // The current household is named explicitly so each household gets its own cache entry
  const householdId = currentUser?.householdId
  const { data: timeline, refetch: refetchTimeline } = useQuery(TimelineItemsDocument, {
    variables: householdId ? { householdIds: [householdId] } : {},
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })
  const { data: leftoversData, refetch: refetchLeftovers } = useQuery(LeftoversDocument, {
    variables: { householdId },
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })
  const { data: householdsData, refetch: refetchHouseholds } = useQuery(HouseholdsDocument)

  const items = timeline?.timelineItems ? [...timeline.timelineItems].sort(byDueDate) : undefined
  const needsAttention = items?.filter((i) => ["overdue", "soon"].includes(statusOf(i)))
  const overdue = items?.filter((i) => statusOf(i) === "overdue").length ?? 0

  const leftovers = leftoversData?.leftovers
    ? [...leftoversData.leftovers].sort(
      (a, b) => (toDate(a.trashBy)?.getTime() ?? Infinity) - (toDate(b.trashBy)?.getTime() ?? Infinity)
    )
    : undefined
  const expiringSoon = leftovers?.filter((l) => {
    const d = toDate(l.trashBy)
    return d && daysFromToday(d) <= 1
  })

  const household = householdsData?.households?.find((h) => h.id === currentUser?.householdId)
  const name = firstName(currentUser?.name)

  return (
    <Page gap={32} onRefresh={() => Promise.all([refetchTimeline(), refetchLeftovers(), refetchHouseholds()])}>
      <View>
        <Text style={styles.date}>
          {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </Text>
        <Text style={styles.greeting}>{greeting()}{name ? `, ${name}` : ""}</Text>
      </View>

      <View style={styles.stats}>
        <Stat
          to="/timeline"
          icon="Loop"
          label="Tasks"
          value={items?.length}
          hint={overdue ? `${overdue} overdue` : needsAttention?.length ? `${needsAttention.length} due soon` : "All caught up"}
          alert={overdue > 0}
        />
        <Stat
          to="/leftovers"
          icon="Cookie"
          label="Leftovers"
          value={leftovers?.length}
          hint={expiringSoon?.length ? `${expiringSoon.length} to toss` : "Nothing expiring"}
          alert={!!expiringSoon?.length}
        />
        <Stat
          to="/households"
          icon="Home"
          label={household ? "Members" : "Households"}
          value={household ? household.users?.length ?? 0 : householdsData?.households?.length}
          hint={household?.name}
        />
      </View>

      {/* Only when kids here have ticked something off */}
      {!!household?.pendingSubmissionCount && <ReviewList householdId={currentUser?.householdId} />}

      <Section title="Needs attention" to="/timeline">
        {!needsAttention && <Skeleton height={80} radius={16} />}
        {needsAttention?.length === 0 && <Quiet>Nothing due in the next couple of days.</Quiet>}
        {needsAttention?.slice(0, 4).map((item) => <Item key={item.id} {...item} />)}
      </Section>

      <Section title="Eat or toss soon" to="/leftovers">
        {!leftovers && <Skeleton height={80} radius={16} />}
        {leftovers?.length === 0 && <Quiet>No leftovers logged.</Quiet>}
        {leftovers?.slice(0, 4).map((leftover) => <LeftoverCard key={leftover.id} {...leftover} />)}
      </Section>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  date: { ...text.sm, color: colors.muted },
  greeting: { ...text["2xl"], ...tight(24), fontWeight: "600", color: colors.ink, marginTop: 4 },
  stats: { flexDirection: "row", gap: 10 },
  statCell: { flex: 1, minWidth: 0 },
  stat: { flex: 1, padding: 14 },
  statPressed: { backgroundColor: colors.raised },
  statIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  statValue: { ...text["2xl"], ...tight(24), fontWeight: "600", color: colors.ink, marginTop: 12 },
  statValueSkeleton: { marginTop: 12 },
  statLabel: { ...text.xs, fontWeight: "500", color: colors.muted },
  statHint: { fontSize: 11, lineHeight: 14, color: colors.muted, marginTop: 4 },
  alert: { color: colors.danger },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 },
  sectionTitle: { ...text.base, ...tight(16), fontWeight: "600", color: colors.ink },
  seeAll: { ...text.sm, fontWeight: "500", color: colors.accent },
  underline: { textDecorationLine: "underline" },
  sectionBody: { gap: 12 },
  quiet: { paddingHorizontal: 16, paddingVertical: 24 },
  quietText: { ...text.sm, color: colors.muted, textAlign: "center" },
}))
