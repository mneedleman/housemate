import { CombinedGraphQLErrors } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { type AssignedTasksEnum, RemoveUserFromHouseholdDocument, TimelineItemsDocument } from "@/__generated__/types"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"

type Props = {
  householdId: string
  householdName: string
  member: { id: string, name?: string | null, email: string }
}

const TASK_CHOICES: { value: AssignedTasksEnum, label: string }[] = [
  { value: "unassign", label: "Unassign them" },
  { value: "assign_to_owner", label: "Assign them to me" },
]

/** Owner only: takes a member out of the household. Their account and other households are untouched. */
const RemoveMemberForm = ({ householdId, householdName, member }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  // Their tasks here need somewhere to go, so the owner is asked first
  const { data, loading: loadingTasks } = useQuery(TimelineItemsDocument, {
    variables: { householdIds: [householdId] },
    fetchPolicy: "network-only",
  })
  const assignedCount = data?.timelineItems?.filter((item) => item.assignees.some((assignee) => assignee.id === member.id)).length ?? 0
  const [assignedTasks, setAssignedTasks] = useState<AssignedTasksEnum>("unassign")
  const [remove, { loading }] = useMutation(RemoveUserFromHouseholdDocument, { refetchQueries: ["households", "timelineItems"] })
  const { close } = useModal()
  const who = member.name || member.email

  const onRemove = () =>
    remove({ variables: { id: householdId, userId: member.id, assignedTasks } })
      .then(() => {
        toast.success(`Removed ${who} from ${householdName}`)
        close()
      })
      .catch((error) => toast.error(CombinedGraphQLErrors.is(error) ? error.message : "Couldn't remove that member"))

  return (
    <View style={styles.form}>
      <Text style={styles.muted}>
        <Text style={styles.strong}>{who}</Text> will lose access to {householdName}&apos;s tasks and leftovers straight
        away. Anything they added stays. To come back, they&apos;ll need a new invitation.
      </Text>
      {assignedCount > 0 && (
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Their assigned tasks">
          <Text style={styles.warnTitle}>{who} is assigned {assignedCount === 1 ? "1 task" : `${assignedCount} tasks`} here.</Text>
          {TASK_CHOICES.map(({ value, label }) => {
            const selected = assignedTasks === value
            return (
              <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setAssignedTasks(value)}
                style={styles.choice} hitSlop={4}>
                <View style={[styles.radio, selected && { borderColor: colors.accent }]}>
                  {selected && <View style={styles.dot} />}
                </View>
                <Text style={[styles.choiceLabel, { color: selected ? colors.ink : colors.muted }]}>{label}</Text>
              </Pressable>
            )
          })}
        </View>
      )}
      {/* Wait for the task count so the choice is never skipped */}
      <FormActions submitLabel="Remove" variant="danger" submitting={loading || loadingTasks} onSubmit={onRemove} />
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  muted: { ...text["15"], color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
  choices: { gap: 10, borderRadius: 12, borderWidth: 1, borderColor: withAlpha(colors.warn, 0.4), backgroundColor: colors.warnSoft, padding: 16 },
  warnTitle: { ...text.sm, fontWeight: "500", color: colors.warn },
  choice: { flexDirection: "row", alignItems: "center", gap: 10 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  choiceLabel: { ...text["15"] },
}))

export default RemoveMemberForm
