import { Text, View } from "react-native"
import { useTheme } from "@/lib/theme"
import Icon from "../ui/Icon"
import { useFieldStyles } from "./fieldStyles"

/** A field's validation message, as on the web: a warning icon and the message in red */
const FieldError = ({ message }: { message?: string }) => {
  const styles = useFieldStyles()
  const { colors } = useTheme()
  if (!message) return null
  return (
    <View style={styles.errorRow} accessibilityRole="alert">
      <Icon name="ExclamationTriangle" size={14} color={colors.danger} />
      <Text style={styles.error}>{message}</Text>
    </View>
  )
}

export default FieldError
