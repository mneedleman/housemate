import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { Text, View } from "react-native"
import { type ChildQuery, PayAllowanceDocument, SetPointValueDocument } from "@/__generated__/types"
import useFeature from "@/hooks/useFeature"
import { makeStyles, text, tight } from "@/lib/theme"
import { relativeDay, shortDate, toDate } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import { Section } from "../pets/PetSections"
import { toast } from "../toast/toast"
import Button from "../ui/Button"
import { errorText, money, pointsLabel } from "./kidUtils"

type Kid = ChildQuery["child"]
type Allowance = Kid["allowance"]

type PayValues = { points: string, note: string }

const PayForm = ({ kid, allowance, householdId }: { kid: Kid, allowance: Allowance, householdId: string }) => {
  const [pay] = useMutation(PayAllowanceDocument, { refetchQueries: ["child", "children"] })
  const formMethods = useForm<PayValues>({ defaultValues: { points: String(allowance.balance), note: "" } })
  const { handleSubmit, control, formState: { isSubmitting } } = formMethods
  const { close } = useModal()
  const points = Number(useWatch({ control, name: "points" })) || 0

  const submit = handleSubmit(({ points, note }) =>
    pay({ variables: { id: kid.id, householdId, points: Number(points), note: note.trim() || null } })
      .then(() => {
        toast.success(`Paid ${kid.name} ${pointsLabel(Number(points))}`)
        close()
      })
      .catch((error) => toast.error(errorText(error, "Couldn't record that"))))

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<PayValues>
          name="points"
          label="Points"
          description={allowance.pointValueCents ? `Worth ${money(points * allowance.pointValueCents)}` : undefined}
          keyboardType="number-pad"
          maxLength={6}
          errorMessage={`Up to ${allowance.balance}`}
          required
          validate={(value) => (Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= allowance.balance) || `Up to ${allowance.balance}`}
        />
        <FormInput<PayValues> name="note" label="What for (optional)" placeholder="Pocket money, or a movie night" maxLength={200} />
        <FormActions submitLabel="Pay out" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

type ValueValues = { dollars: string }

const PointValueForm = ({ householdId, cents }: { householdId: string, cents?: number | null }) => {
  const [setValue] = useMutation(SetPointValueDocument, { refetchQueries: ["child", "children"] })
  const formMethods = useForm<ValueValues>({ defaultValues: { dollars: cents ? (cents / 100).toFixed(2) : "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  const submit = handleSubmit(({ dollars }) => {
    const newCents = dollars.trim() ? Math.round(Number(dollars) * 100) : null
    return setValue({ variables: { householdId, cents: newCents } })
      .then(() => {
        toast.success(newCents ? `A point is worth ${money(newCents)}` : "Points aren't money anymore")
        close()
      })
      .catch(() => toast.error("Couldn't save that"))
  })

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 16 }}>
        <FormInput<ValueValues>
          name="dollars"
          label="What's a point worth? ($)"
          description="Leave blank if points are for rewards rather than money. Applies to every kid in this household."
          placeholder="0.10"
          keyboardType="decimal-pad"
          maxLength={6}
          validate={(value) => !String(value ?? "").trim() || (Number(value) >= 0.01 && Number(value) <= 100) || "From $0.01 to $100"}
        />
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

/** What a kid's earned here from tasks with points, and paying it out. */
const AllowanceCard = ({ kid, householdId }: { kid: Kid, householdId: string }) => {
  const styles = useStyles()
  const { allowance } = kid
  const [payOpen, setPayOpen] = useState(false)
  const [valueOpen, setValueOpen] = useState(false)
  // Paid for: without it, what they've already earned still shows, but can't be paid out
  const hasPoints = useFeature("points", householdId)
  const worth = allowance.balanceCents === null || allowance.balanceCents === undefined ? null : money(allowance.balanceCents)

  if (!hasPoints && !allowance.earned) return null

  return (
    <Section icon="Star" title="Allowance">
      <View style={styles.summary}>
        <Text style={styles.balance}>
          {pointsLabel(allowance.balance)}
          {worth && <Text style={styles.worth}>  {worth}</Text>}
        </Text>
        <Text style={styles.muted}>
          to pay out · {pointsLabel(allowance.earnedThisWeek)} this week · {pointsLabel(allowance.earned)} in all
        </Text>
        {hasPoints && (
          <View style={styles.actions}>
            <Button variant="secondary" size="sm" style={styles.flex} onPress={() => setValueOpen(true)}>
              {allowance.pointValueCents ? `1 point = ${money(allowance.pointValueCents)}` : "Set a point value"}
            </Button>
            <Button size="sm" style={styles.flex} disabled={!allowance.balance} onPress={() => setPayOpen(true)}>Pay out</Button>
          </View>
        )}
      </View>
      {allowance.payouts.map((payout) => {
        const at = toDate(payout.createdAt)
        return (
          <View key={payout.id} style={[styles.payout, styles.divider]}>
            <View style={styles.flex}>
              <Text style={styles.body} numberOfLines={1}>{payout.note || "Paid out"}</Text>
              <Text style={styles.small}>
                {at && `${shortDate(at)} · ${relativeDay(at)}`}
                {payout.paidBy && ` · by ${firstName(payout.paidBy.name) || payout.paidBy.email}`}
              </Text>
            </View>
            <Text style={styles.muted}>
              −{pointsLabel(payout.points)}{payout.amountCents ? ` (${money(payout.amountCents)})` : ""}
            </Text>
          </View>
        )
      })}
      {!hasPoints && (
        <Text style={[styles.hint, styles.divider]}>Points and paying out are part of No Butler Plus.</Text>
      )}
      {hasPoints && !allowance.earned && (
        <Text style={[styles.hint, styles.divider]}>
          Give a task points when you add or edit it; {kid.name} earns them each time it&apos;s done.
        </Text>
      )}

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title={`Pay ${kid.name}`} description="Money or a reward: either way it comes off their balance.">
        {payOpen && <PayForm kid={kid} allowance={allowance} householdId={householdId} />}
      </Modal>
      <Modal open={valueOpen} onClose={() => setValueOpen(false)} title="Point value">
        {valueOpen && <PointValueForm householdId={householdId} cents={allowance.pointValueCents} />}
      </Modal>
    </Section>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  summary: { gap: 4, padding: 16 },
  balance: { ...text["3xl"], ...tight(30), fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  worth: { ...text.lg, fontWeight: "400", color: colors.muted },
  muted: { ...text.sm, color: colors.muted },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  flex: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  payout: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  body: { ...text.sm, color: colors.ink },
  small: { ...text.xs, color: colors.muted },
  hint: { ...text.xs, color: colors.muted, paddingHorizontal: 16, paddingVertical: 12 },
}))

export default AllowanceCard
