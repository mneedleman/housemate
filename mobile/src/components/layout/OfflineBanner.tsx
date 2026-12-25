import { Text, View } from "react-native"
import { useOffline } from "@/lib/connection"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { useOutbox } from "../shopping/offlineShopping"
import Icon from "../ui/Icon"

/** Says there's no connection, what still works, and how many changes are waiting to go */
const OfflineBanner = () => {
  const styles = useStyles()
  const { colors } = useTheme()
  const offline = useOffline()
  const waiting = useOutbox().filter((op) => !op.sent).length
  if (!offline) return null

  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="ExclamationTriangle" size={16} color={colors.warn} />
      <Text style={styles.text}>
        <Text style={styles.strong}>You&apos;re offline. </Text>
        {waiting
          ? `The shopping list still works. ${waiting === 1 ? "1 change" : `${waiting} changes`} will sync when you're back online.`
          : "The shopping list still works, and changes to it sync when you're back online. Everything else may be out of date."}
      </Text>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  banner: {
    flexDirection: "row", alignItems: "flex-start", gap: 10, marginHorizontal: 16, marginBottom: 12, padding: 12,
    borderRadius: 12, borderWidth: 1, borderColor: colors.warn, backgroundColor: colors.warnSoft,
  },
  text: { ...text.sm, flex: 1, color: colors.warn },
  strong: { fontWeight: "600" },
}))

export default OfflineBanner
