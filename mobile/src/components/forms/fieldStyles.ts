import { makeStyles, text, withAlpha } from "@/lib/theme"

/** The web's shared field look (client/src/components/forms/fieldStyles.ts) */
export const useFieldStyles = makeStyles(({ colors }) => ({
  label: { ...text.sm, fontWeight: "500", color: colors.ink, marginBottom: 6 },
  description: { ...text.xs, color: colors.muted, marginBottom: 6 },
  field: {
    flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, borderRadius: 12,
    borderWidth: 1, borderColor: colors.line, backgroundColor: withAlpha(colors.raised, 0.6), paddingHorizontal: 14,
  },
  focused: { borderColor: colors.accent, backgroundColor: colors.surface },
  invalid: { borderColor: colors.danger },
  disabled: { borderStyle: "dashed", opacity: 0.7 },
  input: { flex: 1, minHeight: 42, fontSize: 15, color: colors.ink, paddingVertical: 0 },
  multiline: { minHeight: 96, paddingVertical: 12, lineHeight: 22, textAlignVertical: "top" },
  value: { ...text["15"], flex: 1, color: colors.ink },
  placeholder: { color: withAlpha(colors.muted, 0.8) },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  error: { ...text.sm, color: colors.danger, flexShrink: 1 },
}))
