import { useQuery } from "@apollo/client/react"
import { CheckboxIcon, LoopIcon, PlusIcon } from '@radix-ui/react-icons'
import { useState } from 'react'
import { TimelineItemsDocument } from 'src/__generated__/types'
import { useCreate } from '../layout/CreateContext'
import Button from '../ui/Button'
import EmptyState from '../ui/EmptyState'
import Modal from '../modal/Modal'
import AddTemplatesForm from './templates/AddTemplatesForm'
import HouseholdFilter from './HouseholdFilter'
import { ALL_HOUSEHOLDS, useHouseholdSelection } from './useHouseholdSelection'
import { SkeletonList } from '../ui/Skeleton'
import SuggestionCard from '../suggestions/SuggestionCard'
import RemindersPrompt from '../notifications/RemindersPrompt'
import PauseBanner from '../pauses/PauseBanner'
import Item from './Item'
import { byDueDate, statusOf, type TimelineStatus } from './timelineUtils'

const SECTIONS: { status: TimelineStatus; label: string }[] = [
  { status: "overdue", label: "Overdue" },
  { status: "today", label: "Due today" },
  { status: "soon", label: "Due soon" },
  { status: "later", label: "Upcoming" },
  { status: "unscheduled", label: "Not scheduled" },
]

const Timeline = () => {
  const selection = useHouseholdSelection()
  const { data, loading } = useQuery(TimelineItemsDocument, {
    variables: selection.variables,
    skip: !selection.variables,
    // Show what's cached at once, but refresh it: housemates change items too
    fetchPolicy: "cache-and-network",
  })
  const { openCreate } = useCreate()
  const [pickingTemplates, setPickingTemplates] = useState(false)
  const showingAll = selection.value === ALL_HOUSEHOLDS

  const filter = <HouseholdFilter {...selection} />

  if ((loading || !selection.variables) && !data) {
    return <div className="space-y-6">{filter}<SkeletonList /></div>
  }

  const items = [...(data?.timelineItems ?? [])].sort(byDueDate)

  if (!items.length) {
    // New tasks go into the current household, so only offer "New task" when viewing it
    const emptyState = selection.isCurrent || !selection.value
      ? {
        title: "No tasks yet",
        description: "Add the chores that keep coming back — trash, laundry, watering plants — and see what's due at a glance.",
        action: (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button icon={<CheckboxIcon />} onClick={() => setPickingTemplates(true)}>Pick common tasks</Button>
            <Button variant="secondary" icon={<PlusIcon />} onClick={openCreate}>New task</Button>
          </div>
        ),
      }
      : {
        title: showingAll ? "No tasks in any household" : `No tasks in ${selection.selected?.name ?? "this household"}`,
        description: "Tasks you add go into your current household.",
      }
    return (
      <div className="space-y-6">
        {filter}
        <PauseBanner />
        <SuggestionCard />
        <EmptyState icon={<LoopIcon />} {...emptyState} />
        <Modal
          open={pickingTemplates}
          onClose={() => setPickingTemplates(false)}
          title="Pick common tasks"
          description="Choose the ones your household needs. Each comes with a sensible repeat."
        >
          {/* Unmounted when closed, so it starts with nothing chosen each time */}
          {pickingTemplates && <AddTemplatesForm />}
        </Modal>
      </div>
    )
  }

  return (
    <div className="space-y-8 mb-10">
      {filter}
      <PauseBanner />
      <SuggestionCard />
      <RemindersPrompt taskCount={items.length} />
      {SECTIONS.map(({ status, label }) => {
        const group = items.filter((item) => statusOf(item) === status)
        if (!group.length) return null

        return (
          <section key={status} aria-labelledby={`section-${status}`}>
            <h2 id={`section-${status}`} className="mb-3 flex items-center gap-2 text-sm font-medium text-muted">
              {label}
              <span className="rounded-full bg-raised px-2 py-0.5 text-xs">{group.length}</span>
            </h2>
            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.map(item => <Item {...item} showHousehold={showingAll} key={item.id} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export default Timeline
