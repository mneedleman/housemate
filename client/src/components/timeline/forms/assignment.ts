import type { TimelineItemFragment } from "src/__generated__/types"

/** Who's responsible for a task: nobody, one person, or people taking turns */
export type Assignment = "nobody" | "person" | "rotation"

/** The form fields AssignmentFields binds to */
export type AssignmentValues = {
  assignment?: Assignment
  assigneeId?: string | null
  rotationUserIds?: string[] | null
}

/** The form's starting values for a task (or a new one, without). */
export const assignmentDefaults = (item?: Pick<TimelineItemFragment, "assignee" | "rotation">): AssignmentValues => ({
  assignment: item?.rotation ? "rotation" : item?.assignee ? "person" : "nobody",
  assigneeId: item?.assignee?.id ?? "",
  rotationUserIds: item?.rotation?.map((member) => member.id) ?? [],
})

/**
 * The mutation's assigneeId and rotationUserIds for what was chosen. An empty rotation stops one
 * when editing (and is ignored when adding). Taking turns, assigneeId is whose turn it is.
 */
export const assignmentVariables = ({ assignment, assigneeId, rotationUserIds }: AssignmentValues, isPrivate: boolean) => {
  // A private task is only ever yours
  if (isPrivate || assignment === "nobody" || !assignment) return { assigneeId: null, rotationUserIds: [] }
  if (assignment === "person") return { assigneeId: assigneeId || null, rotationUserIds: [] }

  const ids = rotationUserIds ?? []
  return { assigneeId: assigneeId && ids.includes(assigneeId) ? assigneeId : (ids[0] ?? null), rotationUserIds: ids }
}
