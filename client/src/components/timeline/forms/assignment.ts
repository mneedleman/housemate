import type { TimelineItemFragment } from "src/__generated__/types"

/** Who's responsible for a task: nobody, one or more people, or people taking turns (one at a time) */
export type Assignment = "nobody" | "people" | "rotation"

/** The form fields AssignmentFields binds to */
export type AssignmentValues = {
  assignment?: Assignment
  /** Assigned to people: who */
  assigneeIds?: string[] | null
  /** Taking turns: whose turn it is */
  assigneeId?: string | null
  rotationUserIds?: string[] | null
}

/** The form's starting values for a task (or a new one, without). */
export const assignmentDefaults = (item?: Pick<TimelineItemFragment, "assignees" | "rotation">): AssignmentValues => ({
  assignment: item?.rotation ? "rotation" : item?.assignees.length ? "people" : "nobody",
  assigneeIds: item?.rotation ? [] : (item?.assignees.map((member) => member.id) ?? []),
  assigneeId: item?.assignees[0]?.id ?? "",
  rotationUserIds: item?.rotation?.map((member) => member.id) ?? [],
})

/**
 * The mutation's assigneeIds, assigneeId and rotationUserIds for what was chosen. An empty
 * rotation stops one when editing (and is ignored when adding). Taking turns, it's one person at
 * a time, so only assigneeId (whose turn it is) is sent.
 */
export const assignmentVariables = ({ assignment, assigneeIds, assigneeId, rotationUserIds }: AssignmentValues, isPrivate: boolean) => {
  // A private task is only ever yours
  if (isPrivate || assignment === "nobody" || !assignment) return { assigneeIds: [], rotationUserIds: [] }
  if (assignment === "people") return { assigneeIds: assigneeIds ?? [], rotationUserIds: [] }

  const ids = rotationUserIds ?? []
  return { assigneeId: assigneeId && ids.includes(assigneeId) ? assigneeId : (ids[0] ?? null), rotationUserIds: ids }
}
