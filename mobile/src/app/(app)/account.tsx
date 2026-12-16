import { Linking, Text, View } from "react-native"
import { useAuth } from "@/auth/authContext"
import Page from "@/components/layout/Page"
import Avatar from "@/components/ui/Avatar"
import Button from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import { WEB_URL } from "@/lib/config"
import { makeStyles, text } from "@/lib/theme"

export default function AccountScreen() {
  const styles = useStyles()
  const { currentUser, logout } = useAuth()

  return (
    <Page gap={16}>
      <Card style={styles.profile}>
        <Avatar name={currentUser?.name} email={currentUser?.email} />
        <View style={styles.profileText}>
          <Text style={styles.name} numberOfLines={1}>{currentUser?.name || "Signed in"}</Text>
          <Text style={styles.email} numberOfLines={1}>{currentUser?.email}</Text>
        </View>
      </Card>
      <Card style={styles.links}>
        <Text style={styles.note}>Changing your name, password and notifications is on the web for now.</Text>
        <Button variant="secondary" block onPress={() => Linking.openURL(`${WEB_URL}/account`)}>Open settings on the web</Button>
        <View style={styles.legal}>
          <Button variant="ghost" size="sm" onPress={() => Linking.openURL(`${WEB_URL}/terms`)}>Terms of Service</Button>
          <Button variant="ghost" size="sm" onPress={() => Linking.openURL(`${WEB_URL}/privacy`)}>Privacy Policy</Button>
        </View>
      </Card>
      <Button variant="danger-ghost" icon="Exit" block onPress={logout}>Log out</Button>
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  profile: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  profileText: { flex: 1, minWidth: 0 },
  name: { ...text.base, fontWeight: "600", color: colors.ink },
  email: { ...text.sm, color: colors.muted },
  links: { padding: 16, gap: 12 },
  note: { ...text.sm, color: colors.muted },
  legal: { flexDirection: "row", justifyContent: "center", gap: 8 },
}))
