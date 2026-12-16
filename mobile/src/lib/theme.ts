import { useMemo } from "react"
import { type ColorSchemeName, type ImageStyle, Platform, StyleSheet, type TextStyle, useColorScheme, type ViewStyle } from "react-native"

/*
 * Design tokens, the same values as the web client's (client/src/index.css). Light and dark swap
 * with the system setting, as prefers-color-scheme does on the web.
 */
const light = {
  canvas: "#f6f5f2",
  surface: "#ffffff",
  raised: "#f1f0ec",
  line: "#e4e2dc",
  ink: "#1c1b19",
  muted: "#6b6862",

  accent: "#0f766e",
  accentHover: "#0d645d",
  accentInk: "#ffffff",
  accentSoft: "#e0f2ef",
  accentSoftInk: "#0b5751",

  danger: "#c2410c",
  dangerSoft: "#fdece3",
  warn: "#a16207",
  warnSoft: "#fbf1d9",
  ok: "#15803d",
  okSoft: "#e3f4e8",

  // Timeline status bars: brighter than the text colors above
  statusLater: "#157e38",
  statusSoon: "#eab308",
  statusOverdue: "#e11616",
}

export type Colors = typeof light

const dark: Colors = {
  canvas: "#121211",
  surface: "#1b1b19",
  raised: "#252523",
  line: "#2f2f2c",
  ink: "#ecebe7",
  muted: "#9c9a93",

  accent: "#2dd4bf",
  accentHover: "#5eead4",
  accentInk: "#042f2b",
  accentSoft: "#10302c",
  accentSoftInk: "#8ff0e0",

  danger: "#fb923c",
  dangerSoft: "#3a2116",
  warn: "#facc15",
  warnSoft: "#34290f",
  ok: "#4ade80",
  okSoft: "#13301d",

  statusLater: "#157e38",
  statusSoon: "#facc15",
  statusOverdue: "#e11616",
}

type Scheme = "light" | "dark"
const schemeOf = (name: ColorSchemeName | null): Scheme => (name === "dark" ? "dark" : "light")

export type Theme = {
  scheme: Scheme
  colors: Colors
  shadow: { card: ViewStyle, pop: ViewStyle }
}

// --shadow-card / --shadow-pop. Dark mode drops them: on near-black they only muddy the edges.
const shadows = (scheme: Scheme): Theme["shadow"] => {
  if (scheme === "dark") return { card: {}, pop: { shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 12 } }
  return {
    card: Platform.select<ViewStyle>({
      ios: { shadowColor: "#1c1b19", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
      default: { elevation: 1 },
    }),
    pop: Platform.select<ViewStyle>({
      ios: { shadowColor: "#1c1b19", shadowOpacity: 0.25, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } },
      default: { elevation: 10 },
    }),
  }
}

const themes: Record<Scheme, Theme> = {
  light: { scheme: "light", colors: light, shadow: shadows("light") },
  dark: { scheme: "dark", colors: dark, shadow: shadows("dark") },
}

export const useTheme = () => themes[schemeOf(useColorScheme())]

/**
 * Styles that read the theme, built once per color scheme:
 *   const useStyles = makeStyles(({ colors }) => ({ title: { color: colors.ink } }))
 *   const styles = useStyles()
 */
type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>

export const makeStyles = <T extends NamedStyles>(build: (theme: Theme) => T & NamedStyles) => {
  const cache: Partial<Record<Scheme, T>> = {}
  return () => {
    const theme = useTheme()
    return useMemo(() => (cache[theme.scheme] ??= StyleSheet.create(build(theme))), [theme])
  }
}

/** Tailwind's text sizes the web client uses, as [fontSize, lineHeight] */
export const text = {
  "11": { fontSize: 11, lineHeight: 14 },
  xs: { fontSize: 12, lineHeight: 16 },
  sm: { fontSize: 14, lineHeight: 20 },
  "15": { fontSize: 15, lineHeight: 22 },
  base: { fontSize: 16, lineHeight: 24 },
  lg: { fontSize: 18, lineHeight: 28 },
  xl: { fontSize: 20, lineHeight: 28 },
  "2xl": { fontSize: 24, lineHeight: 32 },
  "3xl": { fontSize: 30, lineHeight: 36 },
} as const

// Tailwind's tracking-tight
export const tight = (fontSize: number) => ({ letterSpacing: -0.025 * fontSize })

/** "#rrggbb" with an alpha, like Tailwind's bg-surface/90 */
export const withAlpha = (hex: string, alpha: number) =>
  `${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`
