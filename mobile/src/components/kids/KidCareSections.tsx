import type { ReactNode } from "react"
import { Linking, Pressable, Text, View } from "react-native"
import { makeStyles, text, tight } from "@/lib/theme"
import { Section } from "../pets/PetSections"
import { mapsUrl } from "../pets/petUtils"
import Avatar from "../ui/Avatar"
import Badge from "../ui/Badge"
import Card from "../ui/Card"
import { KID_LIST_KEYS, KID_LISTS, type KidCare, type KidListKey } from "./kidLists"
import { ageLabel } from "./kidUtils"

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

const ListBody = ({ kid, list }: { kid: KidCare, list: KidListKey }) => {
  const styles = useStyles()
  switch (list) {
    case "routine":
      return kid.routine.map((r, i) => <Row key={i} first={i === 0} lead={r.time} title={r.task} />)
    case "medications":
      return kid.medications.map((m, i) => (
        <Row key={i} first={i === 0} title={<><Text style={styles.strong}>{m.name}</Text>{m.dose && ` · ${m.dose}`}</>}
          detail={joined(m.schedule, m.notes)} />
      ))
    case "school":
      return kid.school.map((s, i) => <Row key={i} first={i === 0} lead={s.item} title={s.details} />)
    case "contacts":
      return kid.contacts.map((c, i) => (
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
          {kid.notes.map((n, i) => (
            <View key={i} style={styles.note}>
              <Text style={styles.bullet}>•</Text>
              <Text style={[styles.body, styles.flex]}>{n}</Text>
            </View>
          ))}
        </View>
      )
  }
}

export const KidHeader = ({ kid, children }: { kid: { name: string, age?: number | null, allergies?: string | null }, children?: ReactNode }) => {
  const styles = useStyles()
  return (
    <Card style={styles.header}>
      <View style={styles.headerTop}>
        <Avatar name={kid.name} />
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>{kid.name}</Text>
          {!!ageLabel(kid.age) && <Text style={styles.summary}>{ageLabel(kid.age)}</Text>}
          {!!kid.allergies && <View style={styles.allergies}><Badge tone="warn" icon="ExclamationTriangle">Allergies: {kid.allergies}</Badge></View>}
        </View>
      </View>
      {children}
    </Card>
  )
}

type Props = {
  kid: KidCare
  /** Shows an Edit button on each section; leave out for a read-only view */
  onEdit?: (list: KidListKey) => void
}

/** A kid's care info, section by section. Read-only sections with nothing in them are left out. */
const KidCareSections = ({ kid, onEdit }: Props) => (
  <>
    {KID_LIST_KEYS.filter((key) => onEdit || kid[key].length).map((key) => {
      const { icon, title } = KID_LISTS[key]
      return (
        <Section key={key} icon={icon} title={title} empty={!kid[key].length} onEdit={onEdit && (() => onEdit(key))}>
          <ListBody kid={kid} list={key} />
        </Section>
      )
    })}
  </>
)

const useStyles = makeStyles(({ colors }) => ({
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
  header: { gap: 12, padding: 16 },
  headerTop: { flexDirection: "row", alignItems: "center", gap: 16 },
  name: { ...text.xl, ...tight(20), fontWeight: "600", color: colors.ink },
  summary: { ...text.sm, color: colors.muted },
  allergies: { marginTop: 6, alignItems: "flex-start" },
}))

export default KidCareSections
