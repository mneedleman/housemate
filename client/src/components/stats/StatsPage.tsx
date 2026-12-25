import { useQuery } from "@apollo/client/react"
import { BarChartIcon, CheckCircledIcon, LoopIcon } from "@radix-ui/react-icons"
import { useState } from "react"
import { DoneTasksDocument, HouseholdStatsDocument, HouseholdsDocument } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import { cn } from "src/utils/cn"
import { relativeDay, shortDate, toDate } from "src/utils/dateUtils"
import { firstName } from "src/utils/stringUtils"
import { useAuth } from "../auth/authContext"
import Modal from "../modal/Modal"
import Avatar from "../ui/Avatar"
import Button from "../ui/Button"
import Card from "../ui/Card"
import EmptyState from "../ui/EmptyState"
import { SkeletonList } from "../ui/Skeleton"
import MakeRecurringForm from "./MakeRecurringForm"

const PERIODS = [
  { days: 7, label: "Week" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "Year" },
]

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–")

/** "8 of 10 on time", or nothing to say without due dates */
const onTimeLabel = ({ doneOnTime, doneWithDueDate }: { doneOnTime: number, doneWithDueDate: number }) =>
  doneWithDueDate ? `${percent(doneOnTime, doneWithDueDate)} on time` : null

const Section = ({ title, children }: { title: string, children: React.ReactNode }) => (
  <section>
    <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>
    {children}
  </section>
)

const DoneOneOffs = ({ householdId }: { householdId: string }) => {
  const { data } = useQuery(DoneTasksDocument, { variables: { householdIds: [householdId] }, fetchPolicy: "cache-and-network" })
  const [making, setMaking] = useState<{ id: string, title: string } | null>(null)
  const tasks = data?.doneTasks ?? []
  if (!tasks.length) return null

  return (
    <Section title="Done one-offs">
      <Card className="divide-y divide-line">
        {tasks.map(({ id, title, lastCompletedAt }) => {
          const done = toDate(lastCompletedAt)
          return (
            <div key={id} className="flex items-center gap-3 px-4 py-3">
              <CheckCircledIcon className="h-4 w-4 shrink-0 text-ok" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{title}</p>
                {done && <p className="text-xs text-muted">Done {shortDate(done)} · {relativeDay(done)}</p>}
              </div>
              <Button variant="secondary" size="sm" icon={<LoopIcon />} onClick={() => setMaking({ id, title })}>
                Make recurring
              </Button>
            </div>
          )
        })}
      </Card>
      <Modal
        open={!!making}
        onClose={() => setMaking(null)}
        title="Make recurring"
        description="Pick a repeat and it goes back on the timeline, scheduled from when it was done."
      >
        {making && <MakeRecurringForm {...making} />}
      </Modal>
    </Section>
  )
}

/** Stats are paid for: without them, this says so, and done one-offs still show */
const StatsOnPlus = () => (
  <Card className="flex items-start gap-3 p-4">
    <BarChartIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
    <div className="min-w-0">
      <h2 className="text-[15px] font-medium">Who's doing what</h2>
      <p className="text-sm text-muted">
        Everyone's share of the work, and how often tasks get done on time, is part of No Butler Plus.
        Each task's recent history is in its details.
      </p>
    </div>
  </Card>
)

/**
 * Who's done what in a household, how often tasks are done on time (paid for), and done one-offs,
 * which anyone can make recurring.
 */
const StatsPage = () => {
  const { currentUser } = useAuth()
  const { data: householdsData } = useQuery(HouseholdsDocument)
  const households = householdsData?.households ?? []
  const [chosenHousehold, setHousehold] = useState<string | null>(null)
  const householdId = chosenHousehold ?? currentUser?.householdId ?? undefined
  const [days, setDays] = useState(30)
  const hasStats = useFeature("stats", householdId)
  const { data, loading } = useQuery(HouseholdStatsDocument, {
    variables: { householdId, days },
    skip: !householdId || !hasStats,
    fetchPolicy: "cache-and-network",
  })
  const stats = data?.householdStats

  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      {households.length > 1 && (
        <select
          aria-label="Household"
          className="rounded-xl border border-line bg-surface px-3 py-2 text-sm"
          value={householdId}
          onChange={(e) => setHousehold(e.target.value)}
        >
          {households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
      )}
      {hasStats && <div role="tablist" aria-label="Period" className="flex rounded-xl border border-line p-0.5">
        {PERIODS.map((period) => (
          <button
            key={period.days}
            type="button"
            role="tab"
            aria-selected={days === period.days}
            onClick={() => setDays(period.days)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              days === period.days ? "bg-accent-soft text-accent-soft-ink" : "text-muted hover:text-ink",
            )}
          >
            {period.label}
          </button>
        ))}
      </div>}
    </div>
  )

  if (!householdId) {
    return <EmptyState icon={<BarChartIcon />} title="No household yet" description="Join or create a household to see who's doing what." />
  }
  if (!hasStats) {
    return (
      <div className="space-y-8">
        {households.length > 1 && controls}
        <StatsOnPlus />
        <DoneOneOffs householdId={householdId} />
      </div>
    )
  }
  if (loading && !stats) return <div className="space-y-6">{controls}<SkeletonList /></div>

  return (
    <div className="space-y-8">
      {controls}

      {!stats?.done ? (
        <EmptyState icon={<BarChartIcon />} title="Nothing done yet" description="Once tasks are marked done, you'll see who did what here." />
      ) : (
        <>
          <Section title="Who's doing what">
            <Card className="divide-y divide-line">
              {stats.people.map((person) => {
                const me = person.user.id === currentUser?.id
                const name = me ? "You" : firstName(person.user.name) || person.user.email
                const extras = [
                  onTimeLabel(person),
                  person.skipped ? `${person.skipped} skipped` : null,
                  person.snoozed ? `${person.snoozed} snoozed` : null,
                ].filter(Boolean)
                return (
                  <div key={person.user.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={person.user.name} email={person.user.email} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-medium">{name}</p>
                        <p className="shrink-0 text-sm tabular-nums">
                          {person.done} done <span className="text-muted">· {percent(person.share, 1)}</span>
                        </p>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
                        <div className={cn("h-full rounded-full", me ? "bg-accent" : "bg-ink/40")} style={{ width: `${person.share * 100}%` }} />
                      </div>
                      {extras.length > 0 && <p className="mt-1 text-xs text-muted">{extras.join(" · ")}</p>}
                    </div>
                  </div>
                )
              })}
            </Card>
            <p className="mt-2 text-xs text-muted">
              {stats.done} {stats.done === 1 ? "task" : "tasks"} done{onTimeLabel(stats) ? `, ${onTimeLabel(stats)}` : ""}.
              Private tasks only count for whoever they belong to.
            </p>
          </Section>

          {stats.tasks.length > 0 && (
            <Section title="Tasks">
              <Card className="divide-y divide-line">
                {stats.tasks.map((row) => (
                  <div key={row.task.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{row.task.title}</p>
                      <p className="text-xs text-muted">{row.task.repeatLabel}</p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p>{row.done} done</p>
                      <p className="text-xs text-muted">
                        {[onTimeLabel(row), row.skipped ? `${row.skipped} skipped` : null, row.snoozed ? `${row.snoozed} snoozed` : null]
                          .filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </Card>
            </Section>
          )}
        </>
      )}

      <DoneOneOffs householdId={householdId} />
    </div>
  )
}

export default StatsPage
