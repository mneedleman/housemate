import { useMutation } from "@apollo/client/react"
import { StarIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useForm, useWatch } from "react-hook-form"
import { toast } from "react-toastify"
import { type ChildQuery, PayAllowanceDocument, SetPointValueDocument } from "src/__generated__/types"
import useFeature from "src/hooks/useFeature"
import useToggle from "src/hooks/useToggle"
import { relativeDay, shortDate, toDate } from "src/utils/dateUtils"
import { firstName } from "src/utils/stringUtils"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import { Section } from "../pets/PetSections"
import Button from "../ui/Button"
import { money, pointsLabel } from "./kidUtils"

type Kid = ChildQuery["child"]
type Allowance = Kid["allowance"]

const PayForm = ({ kid, allowance, householdId }: { kid: Kid, allowance: Allowance, householdId: string }) => {
  const [pay] = useMutation(PayAllowanceDocument, { refetchQueries: ["child", "children"] })
  const formMethods = useForm<{ points: string, note: string }>({ defaultValues: { points: String(allowance.balance), note: "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const points = Number(useWatch({ control: formMethods.control, name: "points" })) || 0

  const onSubmit: SubmitHandler<{ points: string, note: string }> = ({ points, note }) =>
    pay({ variables: { id: kid.id, householdId, points: Number(points), note: note || null } })
      .then(() => {
        toast.success(`Paid ${kid.name} ${pointsLabel(Number(points))}`)
        close()
      })
      .catch((error: Error) => toast.error(error.message || "Couldn't record that"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput
          label="Points"
          description={allowance.pointValueCents ? `Worth ${money(points * allowance.pointValueCents)}` : undefined}
          fieldName="points"
          type="number"
          min={1}
          max={allowance.balance}
          inputMode="numeric"
          errorMessage={`Up to ${allowance.balance}`}
          required
          validate={(value) => (Number(value) >= 1 && Number(value) <= allowance.balance) || `Up to ${allowance.balance}`}
        />
        <FormInput label="What for (optional)" placeholder="Pocket money, or a movie night" fieldName="note" maxLength={200} />
        <FormActions submitLabel="Pay out" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

const PointValueForm = ({ householdId, cents }: { householdId: string, cents?: number | null }) => {
  const [setValue] = useMutation(SetPointValueDocument, { refetchQueries: ["child", "children"] })
  const formMethods = useForm<{ dollars: string }>({ defaultValues: { dollars: cents ? (cents / 100).toFixed(2) : "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const onSubmit: SubmitHandler<{ dollars: string }> = ({ dollars }) =>
    setValue({ variables: { householdId, cents: dollars ? Math.round(Number(dollars) * 100) : null } })
      .then(() => {
        toast.success(dollars ? `A point is worth ${money(Math.round(Number(dollars) * 100))}` : "Points aren't money anymore")
        close()
      })
      .catch(() => toast.error("Couldn't save that"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormInput
          label="What's a point worth? ($)"
          description="Leave blank if points are for rewards rather than money. Applies to every kid in this household."
          placeholder="0.10"
          fieldName="dollars"
          type="number"
          step="0.01"
          min={0.01}
          max={100}
          inputMode="decimal"
        />
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

/**
 * What a kid's earned here from tasks with points, and paying it out. Points are paid for: without
 * them, what they've already earned still shows, but it can't be paid out, and there's nothing to
 * show for a kid who's never earned any.
 */
const AllowanceCard = ({ kid, householdId }: { kid: Kid, householdId: string }) => {
  const { allowance } = kid
  const [payOpen, togglePay, setPayOpen] = useToggle()
  const [valueOpen, toggleValue, setValueOpen] = useToggle()
  const hasPoints = useFeature("points", householdId)
  const worth = allowance.balanceCents === null || allowance.balanceCents === undefined ? null : money(allowance.balanceCents)

  if (!hasPoints && !allowance.earned) return null

  return (
    <Section icon={<StarIcon />} title="Allowance">
      <div className="flex flex-wrap items-end gap-4 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {pointsLabel(allowance.balance)}
            {worth && <span className="ml-2 text-lg text-muted">{worth}</span>}
          </p>
          <p className="text-sm text-muted">
            to pay out · {pointsLabel(allowance.earnedThisWeek)} this week · {pointsLabel(allowance.earned)} in all
          </p>
        </div>
        {hasPoints && (
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={toggleValue}>
              {allowance.pointValueCents ? `1 point = ${money(allowance.pointValueCents)}` : "Set a point value"}
            </Button>
            <Button size="sm" disabled={!allowance.balance} onClick={togglePay}>Pay out</Button>
          </div>
        )}
      </div>
      {allowance.payouts.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {allowance.payouts.map((payout) => {
            const at = toDate(payout.createdAt)
            return (
              <li key={payout.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{payout.note || "Paid out"}</p>
                  <p className="text-xs text-muted">
                    {at && `${shortDate(at)} · ${relativeDay(at)}`}
                    {payout.paidBy && ` · by ${firstName(payout.paidBy.name) || payout.paidBy.email}`}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums text-muted">
                  −{pointsLabel(payout.points)}{payout.amountCents ? ` (${money(payout.amountCents)})` : ""}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {!hasPoints && (
        <p className="border-t border-line px-4 py-3 text-xs text-muted">
          Points and paying out are part of No Butler Plus.
        </p>
      )}
      {hasPoints && !allowance.earned && (
        <p className="border-t border-line px-4 py-3 text-xs text-muted">
          Give a task points when you add or edit it; {kid.name} earns them each time it's done.
        </p>
      )}

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title={`Pay ${kid.name}`} description="Money or a reward: either way it comes off their balance.">
        {payOpen && <PayForm kid={kid} allowance={allowance} householdId={householdId} />}
      </Modal>
      <Modal open={valueOpen} onClose={() => setValueOpen(false)} title="Point value">
        <PointValueForm householdId={householdId} cents={allowance.pointValueCents} />
      </Modal>
    </Section>
  )
}

export default AllowanceCard
