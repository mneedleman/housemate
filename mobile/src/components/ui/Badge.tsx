import type { ReactNode } from "react"
import { Text, View } from "react-native"
import { type Colors, makeStyles, text, useTheme } from "@/lib/theme"
import Icon, { type IconName } from "./Icon"

export type Tone = "neutral" | "accent" | "danger" | "warn" | "ok"

export const toneColors = (tone: Tone, colors: Colors) => ({
  neutral: { bg: colors.raised, fg: colors.muted },
  accent: { bg: colors.accentSoft, fg: colors.accentSoftInk },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  warn: { bg: colors.warnSoft, fg: colors.warn },
  ok: { bg: colors.okSoft, fg: colors.ok },
})[tone]

type Props = {
  tone?: Tone
  icon?: IconName
  children: ReactNode
}

const Badge = ({ tone = "neutral", icon, children }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { bg, fg } = toneColors(tone, colors)
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon && <Icon name={icon} size={12} color={fg} />}
      <Text style={[styles.label, { color: fg }]} numberOfLines={1}>{children}</Text>
    </View>
  )
}

const useStyles = makeStyles(() => ({
  badge: {
    flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", maxWidth: "100%",
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2,
  },
  label: { ...text.xs, fontWeight: "500", flexShrink: 1 },
}))

export default Badge
