import type { PropsWithChildren, ReactNode } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import type { PetFragment } from "@/__generated__/types"
import { makeStyles, text, tight, useTheme } from "@/lib/theme"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import Icon, { type IconName } from "../ui/Icon"
import { CARE_LISTS, type CareListKey } from "./careLists"
import PetAvatar from "./PetAvatar"
import { ageFrom, mapsUrl, petSummary, speciesInfo } from "./petUtils"

type SectionProps = {
  icon: IconName
  title: string
  empty?: boolean
  onEdit?: () => void
}

export const Section = ({ icon, title, empty, onEdit, children }: PropsWithChildren<SectionProps>) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerTitle}>
          <Icon name={icon} size={16} color={colors.muted} />
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
        </View>
        {onEdit && (
          <Button variant="ghost" size="sm" icon="Pencil1" onPress={onEdit} accessibilityLabel={`Edit ${title.toLowerCase()}`}>Edit</Button>
        )}
      </View>
      {empty ? <Text style={styles.empty}>Nothing added yet</Text> : children}
    </Card>
  )
}

const Row = ({ lead, title, detail, first }: { lead?: string | null, title: ReactNode, detail?: string, first?: boolean }) => {
  const styles = useStyles()
  return (
    <View style={[styles.row, !first && styles.divider]}>
      {lead ? <Text style={styles.lead}>{lead}</Text> : null}
      <View style={styles.flex}>
        <Text style={styles.body}>{title}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
    </View>
  )
}

const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(". ") || undefined

const ListBody = ({ pet, list }: { pet: PetFragment, list: CareListKey }) => {
  const styles = useStyles()
  switch (list) {
    case "feeding":
      return pet.feeding.map((f, i) => (
        <Row key={i} first={i === 0} lead={f.time}
          title={<>{f.amount && <Text style={styles.strong}>{f.amount} </Text>}{f.food}</>} detail={f.notes ?? undefined} />
      ))
    case "medications":
      return pet.medications.map((m, i) => (
        <Row key={i} first={i === 0} title={<><Text style={styles.strong}>{m.name}</Text>{m.dose && ` · ${m.dose}`}</>}
          detail={joined(m.schedule, m.notes)} />
      ))
    case "routine":
      return pet.routine.map((r, i) => <Row key={i} first={i === 0} lead={r.time} title={r.task} />)
    case "supplies":
      return pet.supplies.map((s, i) => <Row key={i} first={i === 0} lead={s.item} title={s.where} />)
    case "contacts":
      return pet.contacts.map((c, i) => (
        <View key={i} style={[styles.row, styles.center, i > 0 && styles.divider]}>
          <View style={styles.flex}>
            {!!c.role && <Text style={styles.role}>{c.role}</Text>}
            <Text style={[styles.body, styles.strong]}>{c.name}</Text>
            {!!c.address && (
              <Text style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(mapsUrl(c.address!))}>{c.address}</Text>
            )}
            {!!c.notes && <Text style={styles.detail}>{c.notes}</Text>}
          </View>
          {!!c.phone && (
            <Pressable accessibilityRole="link" accessibilityLabel={`Call ${c.name}`} onPress={() => Linking.openURL(`tel:${c.phone}`)}
              style={({ pressed }) => [styles.phone, pressed && styles.phonePressed]}>
              <Text style={styles.phoneText}>{c.phone}</Text>
            </Pressable>
          )}
        </View>
      ))
    case "notes":
      return (
        <View style={styles.notes}>
          {pet.notes.map((n, i) => (
            <View key={i} style={styles.note}>
              <Text style={styles.bullet}>•</Text>
              <Text style={[styles.body, styles.flex]}>{n}</Text>
            </View>
          ))}
        </View>
      )
  }
}

export const PetHeader = ({ pet }: { pet: PetFragment }) => {
  const styles = useStyles()
  return (
    <Card style={styles.petHeader}>
      <PetAvatar species={pet.species} size="lg" />
      <View style={styles.flex}>
        <Text style={styles.petName} numberOfLines={1}>{pet.name}</Text>
        <Text style={styles.summary} numberOfLines={1}>{petSummary(pet)}</Text>
        {!!pet.allergies && <View style={styles.allergies}><Badge tone="warn" icon="ExclamationTriangle">Allergies: {pet.allergies}</Badge></View>}
      </View>
    </Card>
  )
}

type Props = {
  pet: PetFragment
  /** Shows an Edit button on each section; leave out for a read-only view */
  onEdit?: (section: CareListKey | "details") => void
}

/** Everything about a pet, section by section */
const PetSections = ({ pet, onEdit }: Props) => {
  const styles = useStyles()
  const facts = [
    ["Species", speciesInfo(pet.species).label],
    ["Breed", pet.breed],
    ["Age", ageFrom(pet.birthday)],
    ["Weight", pet.weight],
    ["Microchip", pet.microchip],
  ].filter(([, value]) => value) as [string, string][]

  const lists = (Object.keys(CARE_LISTS) as CareListKey[]).filter((key) => onEdit || pet[key].length)

  return (
    <>
      {lists.map((key) => {
        const { icon, title } = CARE_LISTS[key]
        return (
          <Section key={key} icon={icon} title={title} empty={!pet[key].length} onEdit={onEdit && (() => onEdit(key))}>
            <ListBody pet={pet} list={key} />
          </Section>
        )
      })}

      <Section icon="InfoCircled" title="Details" onEdit={onEdit && (() => onEdit("details"))}>
        <View style={styles.facts}>
          {facts.map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={styles.factLabel}>{label}</Text>
              <Text style={styles.factValue}>{value}</Text>
            </View>
          ))}
        </View>
      </Section>
    </>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { overflow: "hidden" },
  header: {
    flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line,
    paddingVertical: 6, paddingRight: 6, paddingLeft: 16,
  },
  headerTitle: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  title: { ...text.sm, fontWeight: "600", color: colors.ink },
  empty: { ...text.sm, color: colors.muted, padding: 16 },
  row: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  center: { alignItems: "center" },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  lead: { ...text.sm, width: 80, fontWeight: "500", color: colors.muted },
  flex: { flex: 1, minWidth: 0 },
  body: { ...text.sm, color: colors.ink },
  strong: { fontWeight: "500" },
  detail: { ...text.xs, color: colors.muted, marginTop: 2 },
  role: { ...text.xs, fontWeight: "500", color: colors.muted },
  link: { ...text.xs, color: colors.accent, marginTop: 2 },
  phone: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  phonePressed: { backgroundColor: colors.accentSoft },
  phoneText: { ...text.sm, fontWeight: "500", color: colors.accent },
  notes: { paddingHorizontal: 16, paddingVertical: 8 },
  note: { flexDirection: "row", gap: 8, paddingVertical: 4 },
  bullet: { ...text.sm, color: colors.muted },
  petHeader: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16 },
  petName: { ...text.xl, ...tight(20), fontWeight: "600", color: colors.ink },
  summary: { ...text.sm, color: colors.muted },
  allergies: { marginTop: 6 },
  facts: { flexDirection: "row", flexWrap: "wrap", padding: 16, rowGap: 12 },
  fact: { width: "50%", paddingRight: 16 },
  factLabel: { ...text.xs, color: colors.muted },
  factValue: { ...text.sm, fontWeight: "500", color: colors.ink },
}))

export default PetSections
