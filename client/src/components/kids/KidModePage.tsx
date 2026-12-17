import { useMutation, useQuery } from "@apollo/client/react"
import { CheckIcon, Cross2Icon, ExitIcon, StarFilledIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { Link, Navigate, useParams } from "react-router"
import { toast } from "react-toastify"
import {
  ChildDocument,
  ChildTasksDocument,
  SubmitTaskForChildDocument,
  TickChecklistStepDocument,
  type TimelineItemFragment,
  WithdrawTaskSubmissionDocument,
} from "src/__generated__/types"
import useLiveUpdates from "src/hooks/useLiveUpdates"
import { cn } from "src/utils/cn"
import { daysFromToday, toDate, weekdayName } from "src/utils/dateUtils"
import { useAuth } from "../auth/authContext"
import Avatar from "../ui/Avatar"
import { SkeletonList } from "../ui/Skeleton"
import { kidName, pointsLabel } from "./kidUtils"

type Task = TimelineItemFragment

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

const TaskCard = ({ task, kid }: { task: Task, kid: { id: string, name: string, needsApproval: boolean } }) => {
  const [tick] = useMutation(TickChecklistStepDocument)
  const [submit, { loading: submitting }] = useMutation(SubmitTaskForChildDocument, { refetchQueries: ["childTasks", "child"] })
  const [withdraw, { loading: withdrawing }] = useMutation(WithdrawTaskSubmissionDocument)
  const [ticking, setTicking] = useState<number | null>(null)
  const waiting = task.submission?.status === "pending"
  const sentBack = task.submission?.status === "returned" ? task.submission : null
  const steps = task.checklist
  const ticked = new Set(task.checklistDone)
  const allTicked = steps.every((_, index) => ticked.has(index))
  const late = whenLabel(task) === "Late!"

  const toggleStep = (index: number) => {
    if (waiting || ticking !== null) return
    setTicking(index)
    tick({ variables: { id: task.id, index, done: !ticked.has(index) } })
      .catch(() => toast.error("That didn't work. Try again!"))
      .finally(() => setTicking(null))
  }

  const done = () =>
    submit({ variables: { id: task.id, childId: kid.id, nextDueAt: task.nextDueAt ?? null } })
      .then(() => toast.success(kid.needsApproval
        ? `🎉 Great job, ${kidName(kid.name)}! A grown-up will check it.`
        : `🎉 Great job, ${kidName(kid.name)}!${task.points ? ` +${pointsLabel(task.points)}` : ""}`))
      .catch((error: Error) => toast.error(error.message || "That didn't work. Try again!"))

  return (
    <li className={cn(
      "overflow-hidden rounded-3xl border-2 bg-surface shadow-card",
      waiting ? "border-ok/60" : sentBack ? "border-warn/70" : late ? "border-danger/50" : "border-line",
    )}>
      <div className="flex items-start gap-3 p-5">
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-semibold uppercase tracking-wide", late ? "text-danger" : "text-muted")}>{whenLabel(task)}</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight wrap-anywhere">{task.title}</h3>
        </div>
        {!!task.points && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-3 py-1.5 text-lg font-semibold text-warn">
            <StarFilledIcon className="h-5 w-5" /> {task.points}
          </span>
        )}
      </div>

      {sentBack && (
        <p className="mx-5 mb-4 rounded-2xl bg-warn-soft px-4 py-3 text-base text-warn">
          <span className="font-semibold">Not quite yet!</span>{sentBack.note ? ` ${sentBack.note}` : " Have another go."}
        </p>
      )}

      {steps.length > 0 && (
        <ol className="flex flex-col gap-2 px-5 pb-4">
          {steps.map((step, index) => {
            const isTicked = ticked.has(index)
            return (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => toggleStep(index)}
                  disabled={waiting}
                  aria-pressed={isTicked}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-4 rounded-2xl border-2 px-4 py-2 text-left text-lg transition-colors",
                    isTicked ? "border-ok bg-ok-soft" : "border-line hover:border-ok/60",
                  )}
                >
                  <span className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-all",
                    isTicked ? "scale-110 border-ok bg-ok text-white" : "border-line text-transparent",
                    ticking === index && "animate-pulse",
                  )}>
                    <CheckIcon className="h-6 w-6" />
                  </span>
                  <span className={cn("min-w-0 flex-1", isTicked && "text-muted line-through")}>{step}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}

      <div className="border-t border-line p-4">
        {waiting ? (
          <div className="flex items-center gap-3">
            <p className="flex-1 text-lg font-medium text-ok">✋ Waiting for a grown-up to check</p>
            <button
              type="button"
              disabled={withdrawing}
              onClick={() => withdraw({ variables: { id: task.id } }).catch(() => toast.error("That didn't work. Try again!"))}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-raised"
            >
              <Cross2Icon /> Oops, not yet
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={done}
            disabled={submitting || !allTicked}
            className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-ok text-xl font-semibold text-white shadow-card transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            <CheckIcon className="h-7 w-7" />
            {allTicked ? "I did it!" : `Tick ${steps.length - ticked.size} more ${steps.length - ticked.size === 1 ? "step" : "steps"}`}
          </button>
        )}
      </div>
    </li>
  )
}

/**
 * A kid's own view, on a parent's device: big cards for what's theirs to do, steps to tick, and an
 * "I did it!" that a grown-up then checks. No menus to wander off into; "Done" goes back.
 */
const KidModePage = () => {
  useLiveUpdates()
  const { id = "" } = useParams()
  const { currentUser } = useAuth()
  const householdId = currentUser?.householdId ?? undefined
  const { data, loading, error } = useQuery(ChildDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })
  const { data: tasksData } = useQuery(ChildTasksDocument, { variables: { id, householdId }, fetchPolicy: "cache-and-network" })

  const kid = data?.child
  if (!kid) {
    if (loading || !currentUser) return <div className="mx-auto max-w-2xl p-6"><SkeletonList count={3} /></div>
    if (error) return <Navigate to="/kids" replace />
    return null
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
    <div className="pt-safe pb-safe min-h-dvh">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:px-6">
        <header className="flex items-center gap-4">
          <Avatar name={kid.name} className="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-3xl font-semibold tracking-tight">Hi, {kidName(kid.name)}!</h1>
            <p className="flex items-center gap-1.5 text-base text-muted">
              <StarFilledIcon className="h-4 w-4 text-warn" />
              {pointsLabel(allowance.balance)}
              {allowance.earnedThisWeek > 0 && ` · ${allowance.earnedThisWeek} this week`}
            </p>
          </div>
          <Link
            to={`/kids/${kid.id}`}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-raised"
          >
            <ExitIcon /> Done
          </Link>
        </header>

        {kid.custody && !kid.hereToday && (
          <p className="rounded-2xl bg-raised px-4 py-3 text-base text-muted">You're at your other home today. These are for when you're back.</p>
        )}

        {!tasks.length && (
          <div className="rounded-3xl border-2 border-dashed border-line px-6 py-12 text-center">
            <p className="text-5xl" aria-hidden>🌟</p>
            <p className="mt-3 text-2xl font-semibold">All done!</p>
            <p className="mt-1 text-base text-muted">Nothing to do right now.</p>
          </div>
        )}
        {now.length > 0 && (
          <ul className="flex flex-col gap-4">
            {now.map((task) => <TaskCard key={task.id} task={task} kid={kid} />)}
          </ul>
        )}
        {later.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold text-muted">{now.length ? "Coming up" : "Nothing for today! Coming up:"}</h2>
            <ul className="flex flex-col gap-4">
              {later.map((task) => <TaskCard key={task.id} task={task} kid={kid} />)}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}

export default KidModePage
