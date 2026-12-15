import { ArrowDownIcon, ArrowUpIcon, CheckIcon, Cross2Icon, PlusIcon } from "@radix-ui/react-icons"
import { useEffect, useMemo } from "react"
import { type FieldValues, useController, useFormContext, useWatch } from "react-hook-form"
import { useAuth } from "src/components/auth/authContext"
import Error from "src/components/forms/Error"
import FormSelect from "src/components/forms/FormSelect"
import { labelClass } from "src/components/forms/fieldStyles"
import Button, { IconButton } from "src/components/ui/Button"
import { cn } from "src/utils/cn"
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
  useEffect(() => {
    if (takingTurns && inOrder.length && !inOrder.includes(assigneeId ?? "")) {
      setValue("assigneeId", inOrder[0])
    }
  }, [takingTurns, inOrder, assigneeId, setValue])

  const allowedModes = useMemo(() => (
    oneOff ? MODES.filter((m => m.value != "rotation")) : MODES
  ), [oneOff])

  // Made a one-off while taking turns: there's no turn to pass on, so it's left with whoever's
  // turn it was, rather than with no option selected and the order still showing
  useEffect(() => {
    if (!oneOff || !takingTurns) return
    people.onChange(assigneeId ? [assigneeId] : [])
    mode.onChange(assigneeId ? "people" : "nobody")
  }, [oneOff, takingTurns, assigneeId, people, mode])

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p id="assignment-label" className={labelClass}>Assigned to</p>
        <div
          role="radiogroup"
          aria-labelledby="assignment-label"
          // One equal column per option, however many are offered (taking turns isn't, for one-offs)
          className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-line bg-raised/60 p-1"
        >
          {allowedModes.map(({ value, label: modeLabel }) => {
            const selected = mode.value === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => mode.onChange(value)}
                className={cn(
                  "min-h-9 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors",
                  selected ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"
                )}
              >
                {modeLabel}
              </button>
            )
          })}
        </div>
      </div>

      {mode.value === "people" && (
        <div>
          <p className="mb-2 text-xs text-muted">Choose one or more. Each of them is reminded about it.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Who it's for">
            {members.map((member) => {
              const on = chosen.includes(member.id)
              return (
                <Button key={member.id} variant={on ? "primary" : "secondary"} size="sm" aria-pressed={on}
                  icon={on ? <CheckIcon /> : <PlusIcon />}
                  onClick={() => toggleChosen(member.id)}>
                  {label(member.id)}
                </Button>
              )
            })}
          </div>
          <Error errorField={peopleState.error} errorMessage={peopleState.error?.message} />
        </div>
      )}

      {takingTurns && (
        <>
          <p className="text-xs text-muted">Marking it done passes it to the next person in line.</p>
          {inOrder.length > 0 && (
            <ol className="divide-y divide-line rounded-xl border border-line">
              {inOrder.map((id, index) => (
                <li key={id} className="flex items-center gap-2 py-1 pr-1 pl-3.5 text-[15px]">
                  <span className="w-5 text-sm text-muted">{index + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{label(id)}</span>
                  <IconButton label={`Move ${label(id)} up`} disabled={index === 0} onClick={() => move(index, -1)}
                    className="disabled:opacity-30">
                    <ArrowUpIcon />
                  </IconButton>
                  <IconButton label={`Move ${label(id)} down`} disabled={index === inOrder.length - 1}
                    onClick={() => move(index, 1)} className="disabled:opacity-30">
                    <ArrowDownIcon />
                  </IconButton>
                  <IconButton label={`Take ${label(id)} out`} onClick={() => setOrder(inOrder.filter((other) => other !== id))}>
                    <Cross2Icon />
                  </IconButton>
                </li>
              ))}
            </ol>
          )}
          {others.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {others.map((member) => (
                <Button key={member.id} variant="secondary" size="sm" icon={<PlusIcon />}
                  onClick={() => setOrder([...inOrder, member.id])}>
                  {label(member.id)}
                </Button>
              ))}
            </div>
          )}
          <Error errorField={orderState.error} errorMessage={orderState.error?.message} />
          {inOrder.length >= 2 && (
            <FormSelect
              label={rotating ? "Whose turn it is" : "Starts with"}
              fieldName="assigneeId"
              options={inOrder.map((id) => ({ value: id, label: label(id) }))}
              required
            />
          )}
        </>
      )}
    </div>
  )
}

export default AssignmentFields
