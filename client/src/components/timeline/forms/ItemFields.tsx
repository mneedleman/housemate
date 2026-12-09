import { useQuery } from "@apollo/client/react";
import { FieldValues, useWatch } from "react-hook-form";
import { HouseholdsDocument } from "src/__generated__/types";
import { useAuth } from "src/components/auth/authContext";
import FormInput from "src/components/forms/FormInput";
import FormSelect, { FormSelectOption } from "src/components/forms/FormSelect";
import TextAreaInput from "src/components/forms/TextAreaInput";
import { useMinDate } from "src/utils/dateUtils";
import AssignmentFields from "./AssignmentFields";
import VisibilityToggle from "./VisibilityToggle";
import { firstName, listNames } from "src/utils/stringUtils";

export const UNIT_OPTIONS: FormSelectOption<FieldValues>[] = [
  { value: "days", label: "Day(s)" },
  { value: "weeks", label: "Week(s)" },
  { value: "months", label: "Month(s)" },
  { value: "years", label: "Year(s)" }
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
        <legend className="mb-1.5 text-sm font-medium">Repeats every</legend>
        <div className="grid grid-cols-[6.5rem_1fr] gap-3">
          <FormInput
            placeholder="1"
            fieldName="frequencyValue"
            type="number"
            inputMode="numeric"
            min={1}
            errorMessage="Required"
            required
          />
          <FormSelect
            placeholder="Choose unit"
            fieldName="frequencyUnit"
            options={UNIT_OPTIONS}
            errorMessage="Pick a unit"
            required
          />
        </div>
      </fieldset>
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
      <FormInput
        label="Last done"
        description="Optional. The date you last did this; leave blank if you never have."
        fieldName="lastCompletedAt"
        type="date"
        allowPast
        max={today}
      />
      <FormInput
        label="Next due"
        description="Optional. Defaults to one repeat after the last-done date."
        fieldName="nextDueAt"
        type="date"
        allowPast
      />
      <TextAreaInput
        label="Notes"
        placeholder="Anything worth remembering"
        fieldName="body"
      />
    </>
  )
}

export default ItemFields
