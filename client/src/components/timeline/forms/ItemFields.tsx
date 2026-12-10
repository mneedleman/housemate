import { useQuery } from "@apollo/client/react";
import { FieldValues, useWatch } from "react-hook-form";
import { HouseholdsDocument } from "src/__generated__/types";
import { useAuth } from "src/components/auth/authContext";
import FormInput from "src/components/forms/FormInput";
import FormSelect, { FormSelectOption } from "src/components/forms/FormSelect";
import TextAreaInput from "src/components/forms/TextAreaInput";
import { cn } from "src/utils/cn";
import { useMinDate } from "src/utils/dateUtils";
import AssignmentFields from "./AssignmentFields";
import RepeatDaysField from "./RepeatDaysField";
import VisibilityToggle from "./VisibilityToggle";
import { firstName, listNames } from "src/utils/stringUtils";

const UNIT_OPTIONS: FormSelectOption<FieldValues>[] = [
  { value: "days", label: "Day(s)" },
  { value: "weeks", label: "Week(s)" },
  { value: "months", label: "Month(s)" },
  { value: "years", label: "Year(s)" },
  { value: "never", label: "Never" }
]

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
  // Weekly tasks can be due on chosen days of the week
  const weekly = String(useWatch({ name: "frequencyUnit" }) ?? "").startsWith("week")
  const oneOff = useWatch({ name: "frequencyUnit" }) == "never"
  const repeatDays: number[] = useWatch({ name: "repeatDays" }) ?? []
  const onChosenDays = weekly && repeatDays.length > 0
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
      <fieldset>
        {/* "Repeats every [2] [weeks]", or for a one-off, "Repeats [Never]" with no number to fill in
            (the server ignores any that's left) */}
        <legend className="mb-1.5 text-sm font-medium">{oneOff ? "Repeats" : "Repeats every"}</legend>
        <div className={cn("grid gap-3", !oneOff && "grid-cols-[6.5rem_1fr]")}>
          {!oneOff && (
            <FormInput
              placeholder="1"
              fieldName="frequencyValue"
              type="number"
              inputMode="numeric"
              min={1}
              errorMessage="Required"
              required
            />
          )}
          <FormSelect
            placeholder="Choose unit"
            fieldName="frequencyUnit"
            options={UNIT_OPTIONS}
            errorMessage="Pick a unit"
            required
          />
        </div>
      </fieldset>
      {weekly && <RepeatDaysField />}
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
              {onChosenDays
                ? "Defaults to the next of the chosen days."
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
