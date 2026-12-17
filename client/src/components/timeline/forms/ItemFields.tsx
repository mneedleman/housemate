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

type Member = { id: string, name?: string | null, email: string, isChild?: boolean }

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
  // Points are for kids' allowance
  const hasKids = members.some((member) => member.isChild)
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
        label="Steps"
        description="Optional. One per line, ticked off one at a time: handy for routines, like a bedtime checklist."
        placeholder={"Brush teeth\nPajamas on\nPick out tomorrow's clothes"}
        fieldName="steps"
      />
      {hasKids && !isPrivate && (
        <FormInput
          label="Points"
          description="Optional. Earned toward a kid's allowance each time they do it."
          placeholder="5"
          fieldName="points"
          type="number"
          min={1}
          max={1000}
          step={1}
          inputMode="numeric"
          validate={(value) => !value || (Number(value) >= 1 && Number(value) <= 1000) || "From 1 to 1000"}
        />
      )}
      <TextAreaInput
        label="Notes"
        placeholder="Anything worth remembering"
        fieldName="body"
      />
    </>
  )
}

export default ItemFields
