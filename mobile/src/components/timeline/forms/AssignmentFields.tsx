import { useEffect, useMemo } from "react"
import { type FieldValues, useController, useFormContext, useWatch } from "react-hook-form"
import { Text, View } from "react-native"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import FieldError from "../../forms/FieldError"
import FormSelect from "../../forms/FormSelect"
import Segmented from "../../forms/Segmented"
import Button, { IconButton } from "../../ui/Button"
import type { Assignment } from "./assignment"

type Member = { id: string, name?: string | null, email: string }

type Props = {
  /** Members of the task's household */
  members: Member[]
  /** Editing a task that already takes turns: the starting person is whoever's turn it is now */
  rotating?: boolean
}

const MODES: { value: Assignment, label: string }[] = [
  { value: "nobody", label: "No one" },
  { value: "people", label: "People" },
  { value: "rotation", label: "Take turns" },
]

/**
 * Who's responsible for a task: no one, one or more members, or members taking turns (completing
 * it passes it to the next, so it's one person's at a time). Bound to the form's assignment,
 * assigneeIds, assigneeId and rotationUserIds fields; see assignmentVariables for what's sent.
 */
const AssignmentFields = ({ members, rotating = false }: Props) => {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const { setValue } = useFormContext()
  const { field: mode } = useController<FieldValues>({ name: "assignment", defaultValue: "nobody" })
  const { field: order, fieldState: orderState } = useController<FieldValues>({
    name: "rotationUserIds",
    defaultValue: [],
    rules: {
      validate: (ids: string[], values) =>
        values.assignment !== "rotation" || ids.length >= 2 || "Add at least two people to take turns",
    },
  })
  const { field: people, fieldState: peopleState } = useController<FieldValues>({
    name: "assigneeIds",
    defaultValue: [],
    rules: {
      validate: (ids: string[], values) =>
        values.assignment !== "people" || ids.length > 0 || "Choose who it's for",
    },
  })
  const assigneeId = useWatch({ name: "assigneeId" }) as string | null | undefined
  // No schedule: a one-off
  const oneOff = useWatch({ name: "schedule" }) === null

  const ids: string[] = order.value ?? []
  const byId = new Map(members.map((member) => [member.id, member]))
  const label = (id: string) => {
    const member = byId.get(id)
    return member ? `${member.name || member.email}${id === currentUser?.id ? " (you)" : ""}` : ""
  }
  const inOrder = ids.filter((id) => byId.has(id))
  const others = members.filter((member) => !ids.includes(member.id))
  const chosen: string[] = people.value ?? []
  const toggleChosen = (id: string) =>
    people.onChange(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id])
  const setOrder = (next: string[]) => order.onChange(next)
  const move = (index: number, by: number) => {
    const next = [...inOrder]
    const [id] = next.splice(index, 1)
    next.splice(index + by, 0, id)
    setOrder(next)
  }

  // Taking turns, the starting person has to be one of the people taking turns
  const takingTurns = mode.value === "rotation"
  const firstInOrder = inOrder[0]
  const assigneeInOrder = inOrder.includes(assigneeId ?? "")
  useEffect(() => {
    if (takingTurns && firstInOrder && !assigneeInOrder) setValue("assigneeId", firstInOrder)
  }, [takingTurns, firstInOrder, assigneeInOrder, setValue])

  const allowedModes = useMemo(() => (oneOff ? MODES.filter((m) => m.value !== "rotation") : MODES), [oneOff])

  // Made a one-off while taking turns: there's no turn to pass on, so it's left with whoever's
  // turn it was, rather than with no option selected and the order still showing
  const { onChange: setPeople } = people
  const { onChange: setMode } = mode
  useEffect(() => {
    if (!oneOff || !takingTurns) return
    setPeople(assigneeId ? [assigneeId] : [])
    setMode(assigneeId ? "people" : "nobody")
  }, [oneOff, takingTurns, assigneeId, setPeople, setMode])

  return (
    <View style={styles.wrap}>
      <Segmented label="Assigned to" value={mode.value as Assignment} options={allowedModes} onChange={mode.onChange} />

      {mode.value === "people" && (
        <View>
          <Text style={styles.hint}>Choose one or more. Each of them is reminded about it.</Text>
          <View style={styles.chips}>
            {members.map((member) => {
              const on = chosen.includes(member.id)
              return (
                <Button key={member.id} variant={on ? "primary" : "secondary"} size="sm" icon={on ? "Check" : "Plus"}
                  accessibilityState={{ selected: on }} onPress={() => toggleChosen(member.id)}>
                  {label(member.id)}
                </Button>
              )
            })}
          </View>
          <FieldError message={peopleState.error?.message} />
        </View>
      )}

      {takingTurns && (
        <>
          <Text style={styles.hint}>Marking it done passes it to the next person in line.</Text>
          {inOrder.length > 0 && (
            <View style={styles.order}>
              {inOrder.map((id, index) => (
                <View key={id} style={[styles.orderRow, index > 0 && styles.divider]}>
                  <Text style={styles.position}>{index + 1}.</Text>
                  <Text style={styles.name} numberOfLines={1}>{label(id)}</Text>
                  <IconButton icon="ArrowUp" size={15} label={`Move ${label(id)} up`} disabled={index === 0}
                    style={index === 0 && styles.off} onPress={() => move(index, -1)} />
                  <IconButton icon="ArrowDown" size={15} label={`Move ${label(id)} down`} disabled={index === inOrder.length - 1}
                    style={index === inOrder.length - 1 && styles.off} onPress={() => move(index, 1)} />
                  <IconButton icon="Cross2" size={15} label={`Take ${label(id)} out`}
                    onPress={() => setOrder(inOrder.filter((other) => other !== id))} />
                </View>
              ))}
            </View>
          )}
          {others.length > 0 && (
            <View style={styles.chips}>
              {others.map((member) => (
                <Button key={member.id} variant="secondary" size="sm" icon="Plus" onPress={() => setOrder([...inOrder, member.id])}>
                  {label(member.id)}
                </Button>
              ))}
            </View>
          )}
          <FieldError message={orderState.error?.message} />
          {inOrder.length >= 2 && (
            <FormSelect
              label={rotating ? "Whose turn it is" : "Starts with"}
              name="assigneeId"
              options={inOrder.map((id) => ({ value: id, label: label(id) }))}
              required
            />
          )}
        </>
      )}
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: { gap: 12 },
  hint: { ...text.xs, color: colors.muted, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  order: { borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  orderRow: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2, paddingRight: 4, paddingLeft: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  position: { ...text.sm, color: colors.muted, width: 20 },
  name: { ...text["15"], color: colors.ink, flex: 1, minWidth: 0 },
  off: { opacity: 0.3 },
}))

export default AssignmentFields
