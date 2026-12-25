import { useQuery } from "@apollo/client/react"
import { type ReactNode, useState } from "react"
import { Pressable, Text, View } from "react-native"
import { DoneTasksDocument, HouseholdsDocument, HouseholdStatsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import Select from "@/components/forms/Select"
import Page from "@/components/layout/Page"
import Modal from "@/components/modal/Modal"
import MakeRecurringForm from "@/components/stats/MakeRecurringForm"
import Avatar from "@/components/ui/Avatar"
import Button from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import useFeature from "@/hooks/useFeature"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import { relativeDay, shortDate, toDate } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"

const PERIODS = [
  { days: 7, label: "Week" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "Year" },
]

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–")

/** "80% on time", or nothing to say without due dates */
const onTimeLabel = ({ doneOnTime, doneWithDueDate }: { doneOnTime: number, doneWithDueDate: number }) =>
  doneWithDueDate ? `${percent(doneOnTime, doneWithDueDate)} on time` : null

const Section = ({ title, children }: { title: string, children: ReactNode }) => {
  const styles = useStyles()
  return (
    <View>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  )
}

/** Rows in a card, divided by lines (the web's divide-y) */
const Rows = ({ children }: { children: ReactNode[] }) => {
  const styles = useStyles()
  return (
    <Card style={styles.rows}>
      {children.map((child, i) => <View key={i} style={i > 0 && styles.divider}>{child}</View>)}
    </Card>
  )
}

const DoneOneOffs = ({ householdId }: { householdId: string }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { data } = useQuery(DoneTasksDocument, { variables: { householdIds: [householdId] }, fetchPolicy: "cache-and-network" })
  const [making, setMaking] = useState<{ id: string, title: string } | null>(null)
  const tasks = data?.doneTasks ?? []
  if (!tasks.length) return null

  return (
    <Section title="Done one-offs">
      <Rows>
        {tasks.map(({ id, title, lastCompletedAt }) => {
          const done = toDate(lastCompletedAt)
          return (
            <View key={id} style={styles.row}>
              <Icon name="CheckCircled" size={16} color={colors.ok} />
              <View style={styles.flex}>
                <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
                {done && <Text style={styles.small}>Done {shortDate(done)} · {relativeDay(done)}</Text>}
              </View>
              <Button variant="secondary" size="sm" icon="Loop" onPress={() => setMaking({ id, title })}>Make recurring</Button>
            </View>
          )
        })}
      </Rows>
      <Modal open={!!making} onClose={() => setMaking(null)} title="Make recurring"
        description="Pick a repeat and it goes back on the timeline, scheduled from when it was done.">
        {making && <MakeRecurringForm {...making} />}
      </Modal>
    </Section>
  )
}

/** Who's done what in a household, how often tasks are done on time, and done one-offs */
/** Stats are paid for: without them, this says so, and done one-offs still show */
const StatsOnPlus = () => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Card style={styles.row}>
      <Icon name="BarChart" size={16} color={colors.muted} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>Who&apos;s doing what</Text>
        <Text style={styles.small}>
          Everyone&apos;s share of the work, and how often tasks get done on time, is part of No Butler Plus.
          Each task&apos;s recent history is in its details.
        </Text>
      </View>
    </Card>
  )
}

export default function StatsScreen() {
  const styles = useStyles()
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const { data: householdsData } = useQuery(HouseholdsDocument)
  const households = householdsData?.households ?? []
  const [chosenHousehold, setHousehold] = useState<string | null>(null)
  const householdId = chosenHousehold ?? currentUser?.householdId ?? undefined
  const [days, setDays] = useState(30)
  const hasStats = useFeature("stats", householdId)
  const { data, loading, refetch } = useQuery(HouseholdStatsDocument, {
    variables: { householdId, days },
    skip: !householdId || !hasStats,
    fetchPolicy: "cache-and-network",
  })
  const stats = data?.householdStats

  const controls = (
    <View style={styles.controls}>
      {households.length > 1 && (
        <Select value={householdId} compact accessibilityLabel="Household" title="Household"
          options={households.map((h) => ({ value: h.id, label: h.name }))} onChange={setHousehold} />
      )}
      {hasStats && <View accessibilityRole="tablist" style={styles.periods}>
        {PERIODS.map((period) => {
          const on = days === period.days
          return (
            <Pressable key={period.days} accessibilityRole="tab" accessibilityState={{ selected: on }}
              onPress={() => setDays(period.days)} style={[styles.period, on && styles.periodOn]}>
              <Text style={[styles.periodText, on && styles.periodTextOn]}>{period.label}</Text>
            </Pressable>
          )
        })}
      </View>}
    </View>
  )

  if (!householdId) {
    return <Page><EmptyState icon="BarChart" title="No household yet" description="Join or create a household to see who's doing what." /></Page>
  }
  if (!hasStats) {
    return (
      <Page gap={32}>
        {households.length > 1 && controls}
        <StatsOnPlus />
        <DoneOneOffs householdId={householdId} />
      </Page>
    )
  }
  if (loading && !stats) return <Page>{controls}<SkeletonList /></Page>

  return (
    <Page gap={32} onRefresh={refetch}>
      {controls}

      {!stats?.done ? (
        <EmptyState icon="BarChart" title="Nothing done yet" description="Once tasks are marked done, you'll see who did what here." />
      ) : (
        <>
          <Section title="Who's doing what">
            <Rows>
              {stats.people.map((person) => {
                const me = person.user.id === currentUser?.id
                const name = me ? "You" : firstName(person.user.name) || person.user.email
                const extras = [
                  onTimeLabel(person),
                  person.skipped ? `${person.skipped} skipped` : null,
                  person.snoozed ? `${person.snoozed} snoozed` : null,
                ].filter(Boolean)
                return (
                  <View key={person.user.id} style={styles.row}>
                    <Avatar name={person.user.name} email={person.user.email} />
                    <View style={styles.flex}>
                      <View style={styles.spread}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{name}</Text>
                        <Text style={styles.count}>
                          {person.done} done <Text style={styles.mutedInline}>· {percent(person.share, 1)}</Text>
                        </Text>
                      </View>
                      <View style={styles.track}>
                        <View style={[styles.bar, { width: `${person.share * 100}%`, backgroundColor: me ? colors.accent : withAlpha(colors.ink, 0.4) }]} />
                      </View>
                      {extras.length > 0 && <Text style={[styles.small, styles.extras]}>{extras.join(" · ")}</Text>}
                    </View>
                  </View>
                )
              })}
            </Rows>
            <Text style={[styles.small, styles.footnote]}>
              {stats.done} {stats.done === 1 ? "task" : "tasks"} done{onTimeLabel(stats) ? `, ${onTimeLabel(stats)}` : ""}.
              {" "}Private tasks only count for whoever they belong to.
            </Text>
          </Section>

          {stats.tasks.length > 0 && (
            <Section title="Tasks">
              <Rows>
                {stats.tasks.map((row) => (
                  <View key={row.task.id} style={styles.row}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{row.task.title}</Text>
                      <Text style={styles.small}>{row.task.repeatLabel}</Text>
                    </View>
                    <View style={styles.right}>
                      <Text style={styles.count}>{row.done} done</Text>
                      <Text style={styles.small}>
                        {[onTimeLabel(row), row.skipped ? `${row.skipped} skipped` : null, row.snoozed ? `${row.snoozed} snoozed` : null]
                          .filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                  </View>
                ))}
              </Rows>
            </Section>
          )}
        </>
      )}

      <DoneOneOffs householdId={householdId} />
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  controls: { gap: 12 },
  periods: { flexDirection: "row", borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 2, alignSelf: "flex-start" },
  period: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  periodOn: { backgroundColor: colors.accentSoft },
  periodText: { ...text.sm, fontWeight: "500", color: colors.muted },
  periodTextOn: { color: colors.accentSoftInk },
  sectionTitle: { ...text.sm, fontWeight: "500", color: colors.muted, marginBottom: 12 },
  rows: { overflow: "hidden" },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1, minWidth: 0 },
  spread: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  rowTitle: { ...text.sm, fontWeight: "500", color: colors.ink, flexShrink: 1 },
  count: { ...text.sm, color: colors.ink, fontVariant: ["tabular-nums"] },
  mutedInline: { color: colors.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: "hidden", marginTop: 6 },
  bar: { height: "100%", borderRadius: 4 },
  small: { ...text.xs, color: colors.muted },
  extras: { marginTop: 4 },
  footnote: { marginTop: 8 },
  right: { alignItems: "flex-end" },
}))
