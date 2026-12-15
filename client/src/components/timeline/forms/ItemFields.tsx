import { useQuery } from "@apollo/client/react";
import { useWatch } from "react-hook-form";
import { HouseholdsDocument } from "src/__generated__/types";
import { useAuth } from "src/components/auth/authContext";
import FormInput from "src/components/forms/FormInput";
import TextAreaInput from "src/components/forms/TextAreaInput";
import { useMinDate } from "src/utils/dateUtils";
import AssignmentFields from "./AssignmentFields";
import ScheduleField from "./ScheduleField";
import { hasSetDays, type ScheduleValue } from "./schedule";
import VisibilityToggle from "./VisibilityToggle";
import { firstName, listNames } from "src/utils/stringUtils";

type Member = { id: string, name?: string | null, email: string }

type Props = {
  /** The household the task is in, whose members it can be assigned to */
  householdId?: string | null
  /** Only whoever added a task can change who sees it (any new task is yours) */
  canChangeVisibility?: boolean
  /** Editing: whether it was private, and who it was assigned to, to say what making it private changes */
  wasPrivate?: boolean
  assignees?: Member[]
  /** Editing: who takes turns at it, in order, if it rotates */
  rotation?: Member[] | null
}

/** Fields shared by the create and edit task forms. */
const ItemFields = ({ householdId, canChangeVisibility = true, wasPrivate = false, assignees, rotation }: Props) => {
  const today = useMinDate()
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const members = data?.households?.find((h) => h.id === householdId)?.users ?? []
  const isPrivate = !!useWatch({ name: "private" })
  const schedule: ScheduleValue | null = useWatch({ name: "schedule" }) ?? null
  const oneOff = schedule === null
  const onSetDays = !!schedule?.setDays || hasSetDays(schedule)
  // Living alone there's nobody else it could be for, or hidden from
  const shared = members.length > 1
  const hiding = !wasPrivate && isPrivate
  const assignedToOthers = (assignees ?? []).filter((member) => member.id !== currentUser?.id)

  return (
    <>
      <FormInput
        label="Title"
        placeholder="Take out the recycling"
        fieldName="title"
        errorMessage="Give it a title"
        required
      />
      <ScheduleField />
      {shared && canChangeVisibility && (
        <div className="flex flex-col gap-1.5">
          <VisibilityToggle />
          {hiding && householdId && assignees !== undefined && (
            <p className="text-xs text-muted">
              {assignedToOthers.length
                ? `${listNames(assignedToOthers.map((member) => firstName(member.name) || member.email))} will no longer see or be assigned this task.`
                : "Your housemates will no longer see this task."}
              {rotation && " It will stop rotating."}
            </p>
          )}
        </div>
      )}
      {/* A private task is only ever yours */}
      {shared && !isPrivate && <AssignmentFields members={members} rotating={!!rotation} />}
      {!oneOff && <FormInput
        label="Last done"
        description="Optional. The date you last did this; leave blank if you never have."
        fieldName="lastCompletedAt"
        type="date"
        allowPast
        max={today}
      />}
      <div>
        {/* Stacked on phones: side by side, the date and time (each with room for its clear
            button and picker icon) don't fit */}
        <div className="grid gap-3 sm:grid-cols-[1fr_9.5rem]">
          <FormInput
            label={oneOff ? "Due" : "Next due"}
            fieldName="nextDueAt"
            type="date"
            allowPast
          />
          <FormInput
            label="Due by"
            fieldName="dueTime"
            type="time"
          />
        </div>
        <p className="mt-1.5 text-xs text-muted">
          {oneOff
            ? "Optional. Once it's done, it comes off your timeline."
            : <>
              Optional.{" "}
              {onSetDays
                ? "Defaults to the next of the set days."
                : "Defaults to one repeat after the last-done date."}{" "}
              A time applies every time it's due.
            </>}
        </p>
      </div>
      <TextAreaInput
        label="Notes"
        placeholder="Anything worth remembering"
        fieldName="body"
      />
    </>
  )
}

export default ItemFields
