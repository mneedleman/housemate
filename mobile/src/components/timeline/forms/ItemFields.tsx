import { useQuery } from "@apollo/client/react"
import { useWatch } from "react-hook-form"
import { Text, View } from "react-native"
import { HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import { toDateInput } from "@/utils/dateUtils"
import { firstName, listNames } from "@/utils/stringUtils"
import FormDate from "../../forms/FormDate"
import FormInput from "../../forms/FormInput"
import ScheduleField from "../../schedule/ScheduleField"
import { hasSetDays, type ScheduleValue } from "../../schedule/schedule"
import AssignmentFields from "./AssignmentFields"
import VisibilityToggle from "./VisibilityToggle"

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
  const styles = useStyles()
  const today = toDateInput(new Date())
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
      <FormInput name="title" label="Title" placeholder="Take out the recycling" errorMessage="Give it a title" required />
      <ScheduleField />
      {shared && canChangeVisibility && (
        <View style={styles.group}>
          <VisibilityToggle />
          {hiding && householdId && assignees !== undefined && (
            <Text style={styles.hint}>
              {assignedToOthers.length
                ? `${listNames(assignedToOthers.map((member) => firstName(member.name) || member.email))} will no longer see or be assigned this task.`
                : "Your housemates will no longer see this task."}
              {rotation && " It will stop rotating."}
            </Text>
          )}
        </View>
      )}
      {/* A private task is only ever yours */}
      {shared && !isPrivate && <AssignmentFields members={members} rotating={!!rotation} />}
      {!oneOff && (
        <FormDate name="lastCompletedAt" label="Last done" allowPast max={today}
          description="Optional. The date you last did this; leave blank if you never have." />
      )}
      <View style={styles.group}>
        <FormDate name="nextDueAt" label={oneOff ? "Due" : "Next due"} allowPast />
        <FormDate name="dueTime" label="Due by" mode="time" />
        <Text style={styles.hint}>
          {oneOff
            ? "Optional. Once it's done, it comes off your timeline."
            : `Optional. ${onSetDays ? "Defaults to the next of the set days." : "Defaults to one repeat after the last-done date."} A time applies every time it's due.`}
        </Text>
      </View>
      <FormInput name="steps" label="Steps" multiline
        description="Optional. One per line, ticked off one at a time: handy for routines, like a bedtime checklist."
        placeholder={"Brush teeth\nPajamas on\nPick out tomorrow's clothes"} />
      {hasKids && !isPrivate && (
        <FormInput name="points" label="Points" placeholder="5" keyboardType="number-pad" maxLength={4}
          description="Optional. Earned toward a kid's allowance each time they do it."
          validate={(value) => !value || (Number(value) >= 1 && Number(value) <= 1000) || "From 1 to 1000"} />
      )}
      <FormInput name="body" label="Notes" placeholder="Anything worth remembering" multiline />
    </>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  group: { gap: 6 },
  hint: { ...text.xs, color: colors.muted },
}))

export default ItemFields
