import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text, tight, withAlpha } from "@/lib/theme"
import MenuSheet from "../sheet/MenuSheet"
import Avatar from "../ui/Avatar"
import Logo from "./Logo"

/** The account button: the signed-in user, and the everyday account actions */
const UserMenu = () => {
  const styles = useStyles()
  const router = useRouter()
  const { currentUser, logout } = useAuth()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={() => setOpen(true)} style={styles.avatar} hitSlop={4}>
        <Avatar name={currentUser?.name} email={currentUser?.email} />
      </Pressable>
      <MenuSheet
        open={open}
        onClose={() => setOpen(false)}
        header={
          <View>
            <Text style={styles.name} numberOfLines={1}>{currentUser?.name || "Signed in"}</Text>
            <Text style={styles.email} numberOfLines={1}>{currentUser?.email}</Text>
          </View>
        }
        options={[
          { label: "Account", icon: "Gear", onSelect: () => router.navigate("/account") },
          { label: "Log out", icon: "Exit", onSelect: logout },
        ]}
      />
    </>
  )
}

/** The web's sticky page header on phones: compact logo, page title, account button */
const AppHeader = ({ title }: { title: string }) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <Logo compact />
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
        <UserMenu />
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  header: { backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: withAlpha(colors.line, 0.7) },
  row: { height: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  title: { ...text.xl, ...tight(20), flex: 1, fontWeight: "600", color: colors.ink },
  avatar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  name: { ...text.sm, fontWeight: "500", color: colors.ink },
  email: { ...text.xs, color: colors.muted },
}))

export default AppHeader
