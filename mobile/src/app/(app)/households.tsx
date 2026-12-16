import { useQuery } from "@apollo/client/react"
import { Text, View } from "react-native"
import { HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import Page from "@/components/layout/Page"
import Avatar from "@/components/ui/Avatar"
import Badge from "@/components/ui/Badge"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, tight } from "@/lib/theme"

export default function HouseholdsScreen() {
  const styles = useStyles()
  const { currentUser } = useAuth()
  const { data, loading, refetch } = useQuery(HouseholdsDocument, { fetchPolicy: "cache-and-network" })

  if (loading && !data) return <Page><SkeletonList count={2} /></Page>
  const households = data?.households ?? []

  return (
    <Page gap={12} onRefresh={refetch}>
      {!households.length && (
        <EmptyState icon="Home" title="No households yet" description="Create one on the web, or accept an invitation from a housemate." />
      )}
      {households.map((household) => (
        <Card key={household.id} style={styles.card}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>{household.name}</Text>
            {household.id === currentUser?.householdId && <Badge tone="accent">Current</Badge>}
          </View>
          <View style={styles.members}>
            {(household.users ?? []).map((user) => (
              <View key={user.id} style={styles.member}>
                <Avatar name={user.name} email={user.email} size="sm" />
                <View style={styles.memberText}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {user.name || user.email}{user.id === currentUser?.id ? " (you)" : ""}
                  </Text>
                  {user.name && <Text style={styles.memberEmail} numberOfLines={1}>{user.email}</Text>}
                </View>
              </View>
            ))}
          </View>
        </Card>
      ))}
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { padding: 16 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { ...text.base, ...tight(16), fontWeight: "600", color: colors.ink, flexShrink: 1 },
  members: { marginTop: 12, gap: 10 },
  member: { flexDirection: "row", alignItems: "center", gap: 10 },
  memberText: { flex: 1, minWidth: 0 },
  memberName: { ...text.sm, fontWeight: "500", color: colors.ink },
  memberEmail: { ...text.xs, color: colors.muted },
}))
