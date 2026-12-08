import { useQuery } from "@apollo/client/react";
import { FieldValues } from "react-hook-form";
import { HouseholdsDocument } from "src/__generated__/types";
import { useAuth } from "src/components/auth/authContext";
import FormInput from "src/components/forms/FormInput";
import FormSelect, { FormSelectOption } from "src/components/forms/FormSelect";
import TextAreaInput from "src/components/forms/TextAreaInput";
import { useMinDate } from "src/utils/dateUtils";

export const UNIT_OPTIONS: FormSelectOption<FieldValues>[] = [
  { value: "days", label: "Day(s)" },
  { value: "weeks", label: "Week(s)" },
  { value: "months", label: "Month(s)" },
  { value: "years", label: "Year(s)" }
]

type Props = {
  /** The household the task is in, whose members it can be assigned to */
  householdId?: string | null
}

/** Fields shared by the create and edit task forms. */
const ItemFields = ({ householdId }: Props) => {
  const today = useMinDate()
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const members = data?.households?.find((h) => h.id === householdId)?.users ?? []
  const memberOptions: FormSelectOption<FieldValues>[] = members.map((member) => ({
    value: member.id,
    label: `${member.name || member.email}${member.id === currentUser?.id ? " (you)" : ""}`,
  }))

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
      {/* Living alone there's nobody else it could be for */}
      {members.length > 1 && (
        <FormSelect
          label="Assigned to"
          description="Optional. Who's responsible for it."
          placeholder="Anyone"
          fieldName="assigneeId"
          options={memberOptions}
        />
      )}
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
