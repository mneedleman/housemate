import type { ReactNode } from "react"
import { ActivityIndicator, Pressable, type PressableProps, type StyleProp, Text, type ViewStyle } from "react-native"
import { type Colors, makeStyles, text, useTheme } from "@/lib/theme"
import Icon, { type IconName } from "./Icon"

type Variant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost"
type Size = "sm" | "md" | "lg"

export type ButtonProps = Omit<PressableProps, "style" | "children"> & {
  variant?: Variant
  size?: Size
  icon?: IconName
  block?: boolean
  loading?: boolean
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}

const foreground = (variant: Variant, colors: Colors) => ({
  primary: colors.accentInk,
  secondary: colors.ink,
  ghost: colors.ink,
  danger: "#ffffff",
  "danger-ghost": colors.danger,
})[variant]

/** Text, or pieces of text ("Remove {name}" arrives as ["Remove ", name]), which must be in a <Text> */
const isText = (children: ReactNode): boolean =>
  typeof children === "string" || typeof children === "number" ||
  (Array.isArray(children) && children.length > 0 && children.every((child) => typeof child === "string" || typeof child === "number"))

const Button = ({ variant = "primary", size = "md", icon, block, loading, disabled, style, children, ...rest }: ButtonProps) => {
  const styles = useStyles()
  const { colors, shadow } = useTheme()
  const color = foreground(variant, colors)
  const off = disabled || loading

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        styles[variant],
        (variant === "primary" || variant === "danger") && shadow.card,
        pressed && (variant === "primary" ? styles.primaryPressed : variant === "danger" ? styles.dangerPressed : styles.softPressed),
        pressed && styles.pressed,
        block && styles.block,
        off && styles.disabled,
        style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : icon && <Icon name={icon} size={size === "sm" ? 14 : 15} color={color} />}
      {isText(children)
        ? <Text style={[styles.label, styles[`${size}Text`], { color }]} numberOfLines={1}>{children}</Text>
        : children}
    </Pressable>
  )
}

type IconButtonProps = Omit<PressableProps, "style" | "children"> & {
  label: string
  icon: IconName
  size?: number
  style?: StyleProp<ViewStyle>
}

/** A round, 40pt icon-only button (the "…" on cards, header actions) */
export const IconButton = ({ label, icon, size = 20, style, ...rest }: IconButtonProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.iconButton, pressed && styles.softPressed, style]}
      {...rest}
    >
      {({ pressed }) => <Icon name={icon} size={size} color={pressed ? colors.ink : colors.muted} />}
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  base: { flexDirection: "row", alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  // Mobile-first: md is a 44pt touch target
  sm: { height: 36, paddingHorizontal: 12, gap: 6, borderRadius: 8 },
  md: { height: 44, paddingHorizontal: 16, gap: 8, borderRadius: 12 },
  lg: { height: 48, paddingHorizontal: 20, gap: 8, borderRadius: 12 },
  smText: text.sm,
  mdText: text["15"],
  lgText: text.base,
  label: { fontWeight: "500" },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  ghost: {},
  danger: { backgroundColor: colors.danger },
  "danger-ghost": {},
  primaryPressed: { backgroundColor: colors.accentHover },
  dangerPressed: { opacity: 0.9 },
  softPressed: { backgroundColor: colors.raised },
  pressed: { transform: [{ scale: 0.98 }] },
  block: { alignSelf: "stretch" },
  disabled: { opacity: 0.5 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
}))

export default Button
