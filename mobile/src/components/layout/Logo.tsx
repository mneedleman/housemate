import { Text, View } from "react-native"
import Svg, { Path, Rect } from "react-native-svg"
import { makeStyles, text, tight, useTheme } from "@/lib/theme"

/** The app mark: a house on a rounded accent square, as on the web */
export const Mark = ({ size = 32 }: { size?: number }) => {
  const { colors } = useTheme()
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width={32} height={32} rx={9} fill={colors.accent} />
      <Path d="M8 15.5 16 9l8 6.5V23a1 1 0 0 1-1 1h-4.5v-5h-5v5H9a1 1 0 0 1-1-1z" fill={colors.accentInk} />
    </Svg>
  )
}

const Logo = ({ compact }: { compact?: boolean }) => {
  const styles = useStyles()
  return (
    <View style={styles.row} accessibilityLabel="No Butler">
      <Mark />
      {!compact && <Text style={styles.name}>No Butler</Text>}
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { ...text.lg, ...tight(18), fontWeight: "600", color: colors.ink },
}))

export default Logo
