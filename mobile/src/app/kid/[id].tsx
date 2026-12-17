import { useMutation, useQuery } from "@apollo/client/react"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { BackHandler, Pressable, RefreshControl, ScrollView, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import {
  ChildDocument, ChildTasksDocument, SubmitTaskForChildDocument, TickChecklistStepDocument, type TimelineItemFragment,
  WithdrawTaskSubmissionDocument,
} from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { errorText, kidName, pointsLabel } from "@/components/kids/kidUtils"
import { toast } from "@/components/toast/toast"
import Avatar from "@/components/ui/Avatar"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, tight, useTheme, withAlpha } from "@/lib/theme"
import { daysFromToday, toDate, weekdayName } from "@/utils/dateUtils"

type Task = TimelineItemFragment
type Kid = { id: string, name: string, needsApproval: boolean }

/** "Today", "Tomorrow", "Late!", "Friday": big and plain, for kids */
const whenLabel = (task: Task) => {
  const due = toDate(task.nextDueAt)
  if (!due) return "Anytime"
  const days = daysFromToday(due)
  if (days < 0) return "Late!"
  if (days === 0) return "Today"
  if (days === 1) return "Tomorrow"
  return weekdayName(due.getDay(), "long")
}

const TRY_AGAIN = "That didn't work. Try again!"

const TaskCard = ({ task, kid }: { task: Task, kid: Kid }) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [tick] = useMutation(TickChecklistStepDocument)
  const [submit, { loading: submitting }] = useMutation(SubmitTaskForChildDocument, { refetchQueries: ["childTasks", "child"] })
  const [withdraw, { loading: withdrawing }] = useMutation(WithdrawTaskSubmissionDocument)
  const [ticking, setTicking] = useState<number | null>(null)
  const waiting = task.submission?.status === "pending"
  const sentBack = task.submission?.status === "returned" ? task.submission : null
  const steps = task.checklist
  const ticked = new Set(task.checklistDone)
  const left = steps.filter((_, index) => !ticked.has(index)).length
  const when = whenLabel(task)
  const late = when === "Late!"

  const toggleStep = (index: number) => {
    if (waiting || ticking !== null) return
    setTicking(index)
    tick({ variables: { id: task.id, index, done: !ticked.has(index) } })
      .catch(() => toast.error(TRY_AGAIN))
      .finally(() => setTicking(null))
  }

  const done = () =>
    submit({ variables: { id: task.id, childId: kid.id, nextDueAt: task.nextDueAt ?? null } })
      .then(() => toast.success(kid.needsApproval
        ? `🎉 Great job, ${kidName(kid.name)}! A grown-up will check it.`
        : `🎉 Great job, ${kidName(kid.name)}!${task.points ? ` +${pointsLabel(task.points)}` : ""}`))
      .catch((error) => toast.error(errorText(error, TRY_AGAIN)))

  return (
    <View style={[styles.card, waiting ? styles.cardWaiting : sentBack ? styles.cardSentBack : late && styles.cardLate]}>
      <View style={styles.cardTop}>
        <View style={styles.flex}>
          <Text style={[styles.when, late && { color: colors.danger }]}>{when}</Text>
          <Text style={styles.taskTitle}>{task.title}</Text>
        </View>
        {!!task.points && (
          <View style={styles.points} accessibilityLabel={pointsLabel(task.points)}>
            <Icon name="StarFilled" size={18} color={colors.warn} />
            <Text style={styles.pointsText}>{task.points}</Text>
          </View>
        )}
      </View>

      {sentBack && (
        <Text style={styles.sentBack}>
          <Text style={styles.bold}>Not quite yet!</Text>{sentBack.note ? ` ${sentBack.note}` : " Have another go."}
        </Text>
      )}

      {steps.length > 0 && (
        <View style={styles.steps}>
          {steps.map((step, index) => {
            const isTicked = ticked.has(index)
            return (
              <Pressable key={index} onPress={() => toggleStep(index)} disabled={waiting}
                accessibilityRole="checkbox" accessibilityState={{ checked: isTicked, disabled: waiting }}
                style={[styles.step, isTicked && styles.stepTicked]}>
                <View style={[styles.stepCircle, isTicked && styles.stepCircleTicked, ticking === index && styles.stepBusy]}>
                  {isTicked && <Icon name="Check" size={22} color="#ffffff" />}
                </View>
                <Text style={[styles.stepText, isTicked && styles.stepTextTicked]}>{step}</Text>
              </Pressable>
            )
          })}
        </View>
      )}

      <View style={styles.cardFoot}>
        {waiting ? (
          <View style={styles.waitingRow}>
            <Text style={styles.waitingText}>✋ Waiting for a grown-up to check</Text>
            <Pressable disabled={withdrawing} accessibilityRole="button" hitSlop={6}
              onPress={() => withdraw({ variables: { id: task.id } }).catch(() => toast.error(TRY_AGAIN))}
              style={({ pressed }) => [styles.oops, pressed && { backgroundColor: colors.raised }]}>
              <Icon name="Cross2" size={14} color={colors.muted} />
              <Text style={styles.oopsText}>Oops, not yet</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={done} disabled={submitting || left > 0} accessibilityRole="button"
            style={({ pressed }) => [styles.doneButton, (submitting || left > 0) && styles.disabled, pressed && styles.pressedDown]}>
            <Icon name="Check" size={26} color="#ffffff" />
            <Text style={styles.doneText}>{left > 0 ? `Tick ${left} more ${left === 1 ? "step" : "steps"}` : "I did it!"}</Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}

/**
 * A kid's own view, on a parent's phone: big cards for what's theirs to do, steps to tick, and an
 * "I did it!" that a grown-up then checks. No tabs or menus to wander off into, and no swiping
 * back: "Done" goes back.
 */
export default function KidModeScreen() {
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { id = "" } = useLocalSearchParams<{ id: string }>()
  const { currentUser } = useAuth()
  const householdId = currentUser?.householdId ?? undefined
  const { data, loading, error, refetch } = useQuery(ChildDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: tasksData, refetch: refetchTasks } = useQuery(ChildTasksDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const [refreshing, setRefreshing] = useState(false)
  // Android's back button stays here too, like the swipe (see the root layout): Done leaves
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true)
    return () => subscription.remove()
  }, [])

  // Only once they've agreed to the current terms, as everywhere else
  if (currentUser?.termsAccepted === false) return <Redirect href="/" />

  const kid = data?.child
  if (!kid) {
    if (loading || !currentUser) return <View style={[styles.screen, { paddingTop: insets.top + 24 }]}><SkeletonList count={3} /></View>
    if (error || data) return <Redirect href="/kids" />
    return null
  }

  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/kids/${kid.id}`))
  const refresh = () => {
    setRefreshing(true)
    Promise.all([refetch(), refetchTasks()]).finally(() => setRefreshing(false))
  }

  // Due within the week, or anytime; what's further off can wait
  const tasks = (tasksData?.childTasks ?? []).filter((task) => {
    const due = toDate(task.nextDueAt)
    return !due || daysFromToday(due) <= 7
  })
  const now = tasks.filter((task) => ["Late!", "Today"].includes(whenLabel(task)))
  const later = tasks.filter((task) => !now.includes(task))
  const { allowance } = kid

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.muted} colors={[colors.accent]} />}
    >
      <View style={styles.header}>
        <Avatar name={kid.name} />
        <View style={styles.flex}>
          <Text style={styles.hi} numberOfLines={1}>Hi, {kidName(kid.name)}!</Text>
          <View style={styles.balance}>
            <Icon name="StarFilled" size={15} color={colors.warn} />
            <Text style={styles.balanceText}>
              {pointsLabel(allowance.balance)}
              {allowance.earnedThisWeek > 0 && ` · ${allowance.earnedThisWeek} this week`}
            </Text>
          </View>
        </View>
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="Done, back to the grown-ups' app"
          style={({ pressed }) => [styles.doneLink, pressed && { backgroundColor: colors.raised }]}>
          <Icon name="Exit" size={15} color={colors.ink} />
          <Text style={styles.doneLinkText}>Done</Text>
        </Pressable>
      </View>

      {!!kid.custody && !kid.hereToday && (
        <Text style={styles.away}>You&apos;re at your other home today. These are for when you&apos;re back.</Text>
      )}

      {!tasks.length && (
        <View style={styles.allDone}>
          <Text style={styles.allDoneEmoji} accessibilityElementsHidden importantForAccessibility="no">🌟</Text>
          <Text style={styles.allDoneTitle}>All done!</Text>
          <Text style={styles.muted}>Nothing to do right now.</Text>
        </View>
      )}
      {now.map((task) => <TaskCard key={task.id} task={task} kid={kid} />)}
      {later.length > 0 && (
        <>
          <Text style={styles.comingUp}>{now.length ? "Coming up" : "Nothing for today! Coming up:"}</Text>
          {later.map((task) => <TaskCard key={task.id} task={task} kid={kid} />)}
        </>
      )}
    </ScrollView>
  )
}

const useStyles = makeStyles(({ colors, shadow }) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { gap: 16, paddingHorizontal: 16 },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 4 },
  hi: { ...text["3xl"], ...tight(30), fontWeight: "600", color: colors.ink },
  balance: { flexDirection: "row", alignItems: "center", gap: 6 },
  balanceText: { ...text.base, color: colors.muted },
  doneLink: {
    flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 16, borderRadius: 12,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  doneLinkText: { ...text.sm, fontWeight: "500", color: colors.ink },
  away: { ...text.base, color: colors.muted, backgroundColor: colors.raised, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, overflow: "hidden" },
  allDone: { alignItems: "center", borderRadius: 24, borderWidth: 2, borderStyle: "dashed", borderColor: colors.line, paddingVertical: 48, paddingHorizontal: 24 },
  allDoneEmoji: { fontSize: 48, lineHeight: 56 },
  allDoneTitle: { ...text["2xl"], fontWeight: "600", color: colors.ink, marginTop: 12 },
  muted: { ...text.base, color: colors.muted, marginTop: 4 },
  comingUp: { ...text.lg, fontWeight: "600", color: colors.muted, marginTop: 8 },
  card: { borderRadius: 24, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface, ...shadow.card },
  cardWaiting: { borderColor: withAlpha(colors.ok, 0.6) },
  cardSentBack: { borderColor: withAlpha(colors.warn, 0.7) },
  cardLate: { borderColor: withAlpha(colors.danger, 0.5) },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 20 },
  when: { ...text.sm, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5, color: colors.muted },
  taskTitle: { ...text["2xl"], ...tight(24), fontWeight: "600", color: colors.ink, marginTop: 4 },
  points: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: colors.warnSoft, paddingHorizontal: 12, paddingVertical: 6 },
  pointsText: { ...text.lg, fontWeight: "600", color: colors.warn },
  sentBack: {
    ...text.base, color: colors.warn, backgroundColor: colors.warnSoft, borderRadius: 16, overflow: "hidden",
    marginHorizontal: 20, marginBottom: 16, paddingHorizontal: 16, paddingVertical: 12,
  },
  bold: { fontWeight: "600" },
  steps: { gap: 8, paddingHorizontal: 20, paddingBottom: 16 },
  step: {
    flexDirection: "row", alignItems: "center", gap: 16, minHeight: 56, borderRadius: 16, borderWidth: 2,
    borderColor: colors.line, paddingHorizontal: 16, paddingVertical: 8,
  },
  stepTicked: { borderColor: colors.ok, backgroundColor: colors.okSoft },
  stepCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  stepCircleTicked: { borderColor: colors.ok, backgroundColor: colors.ok, transform: [{ scale: 1.1 }] },
  stepBusy: { opacity: 0.5 },
  stepText: { ...text.lg, color: colors.ink, flex: 1, minWidth: 0 },
  stepTextTicked: { color: colors.muted, textDecorationLine: "line-through" },
  cardFoot: { borderTopWidth: 1, borderTopColor: colors.line, padding: 16 },
  waitingRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  waitingText: { ...text.lg, fontWeight: "500", color: colors.ok, flex: 1 },
  oops: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 12, borderRadius: 12 },
  oopsText: { ...text.sm, fontWeight: "500", color: colors.muted },
  doneButton: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 64, borderRadius: 16,
    backgroundColor: colors.ok, ...shadow.card,
  },
  doneText: { ...text.xl, fontWeight: "600", color: "#ffffff" },
  disabled: { opacity: 0.4 },
  pressedDown: { transform: [{ scale: 0.98 }] },
}))
