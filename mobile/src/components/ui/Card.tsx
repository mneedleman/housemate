import { View, type ViewProps } from "react-native"
import { makeStyles, useTheme } from "@/lib/theme"

const Card = ({ style, ...rest }: ViewProps) => {
  const styles = useStyles()
  const { shadow } = useTheme()
  return <View style={[styles.card, shadow.card, style]} {...rest} />
}

const useStyles = makeStyles(({ colors }) => ({
  card: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
}))

export default Card
