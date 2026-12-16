import type { ReactNode } from "react"
import { Text, View } from "react-native"
import { makeStyles, text, useTheme } from "@/lib/theme"
import Card from "./Card"
import Icon, { type IconName } from "./Icon"

type Props = {
  icon: IconName
  title: string
  description?: string
  action?: ReactNode
}

const EmptyState = ({ icon, title, description, action }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Card style={styles.card}>
      <View style={styles.icon}>
        <Icon name={icon} size={24} color={colors.accentSoftInk} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {action && <View style={styles.action}>{action}</View>}
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 48 },
  icon: {
    width: 48, height: 48, borderRadius: 16, marginBottom: 16, backgroundColor: colors.accentSoft,
    alignItems: "center", justifyContent: "center",
  },
  title: { ...text.base, fontWeight: "600", color: colors.ink, textAlign: "center" },
  description: { ...text.sm, color: colors.muted, textAlign: "center", marginTop: 4, maxWidth: 320 },
  action: { marginTop: 20, alignItems: "center", gap: 12 },
}))

export default EmptyState
