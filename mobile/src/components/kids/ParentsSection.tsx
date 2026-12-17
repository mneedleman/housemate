import { useMutation, useQuery } from "@apollo/client/react"
import { Text, View } from "react-native"
import { type ChildFragment, HouseholdsDocument, SetChildGuardianDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import { firstName } from "@/utils/stringUtils"
import { Section } from "../pets/PetSections"
import { toast } from "../toast/toast"
import Avatar from "../ui/Avatar"
import Button, { IconButton } from "../ui/Button"
import { errorText } from "./kidUtils"

type Person = { id: string, name?: string | null, email: string }

/** A kid's parents in your households; parents can add or remove one (keeping at least one). */
const ParentsSection = ({ kid, householdId }: { kid: ChildFragment, householdId: string }) => {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const [setGuardian, { loading }] = useMutation(SetChildGuardianDocument)
  const household = data?.households?.find((h) => h.id === householdId)
  const guardianIds = new Set(kid.guardians.map((g) => g.id))
  const candidates = (household?.users ?? []).filter((member) => !member.isChild && !guardianIds.has(member.id))
  const nameOf = (person: Person) => (person.id === currentUser?.id ? "You" : firstName(person.name) || person.email)

  const change = (person: Person, guardian: boolean) =>
    setGuardian({ variables: { id: kid.id, userId: person.id, guardian, householdId } })
      .then(() => toast.success(guardian ? `${nameOf(person)} is now one of ${kid.name}'s parents` : `${nameOf(person)} is no longer listed as a parent`))
      .catch((error) => toast.error(errorText(error, "Couldn't change that")))

  return (
    <Section icon="Person" title="Parents">
      {kid.guardians.map((guardian, index) => (
        <View key={guardian.id} style={[styles.row, index > 0 && styles.divider]}>
          <Avatar name={guardian.name} email={guardian.email} size="sm" />
          <Text style={styles.name} numberOfLines={1}>{nameOf(guardian)}</Text>
          {kid.isMine && kid.guardians.length > 1 && (
            <IconButton icon="Cross2" size={16} label={`Remove ${nameOf(guardian)} as a parent`} onPress={() => change(guardian, false)}
              style={styles.remove} />
          )}
        </View>
      ))}
      {kid.isMine && candidates.length > 0 && (
        <View style={[styles.candidates, styles.divider]}>
          {candidates.map((member) => (
            <Button key={member.id} variant="secondary" size="sm" icon="Plus" loading={loading} onPress={() => change(member, true)}>
              {nameOf(member)}
            </Button>
          ))}
        </View>
      )}
      <Text style={[styles.note, styles.divider]}>
        Parents get reminders about {kid.name}&apos;s tasks and are asked to check what they tick off.
      </Text>
    </Section>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { ...text.sm, fontWeight: "500", color: colors.ink, flex: 1, minWidth: 0 },
  remove: { marginVertical: -8, marginRight: -8 },
  candidates: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  note: { ...text.xs, color: colors.muted, paddingHorizontal: 16, paddingVertical: 12 },
}))

export default ParentsSection
