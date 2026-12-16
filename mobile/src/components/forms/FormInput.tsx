import { useState } from "react"
import { type Control, Controller, type FieldValues, type Path, type Validate } from "react-hook-form"
import { Text, TextInput, type TextInputProps, View } from "react-native"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import Icon, { type IconName } from "../ui/Icon"

type Props<T extends FieldValues> = {
  control: Control<T>
  name: Path<T>
  label?: string
  icon?: IconName
  required?: boolean
  /** Shown when a required field is left empty */
  errorMessage?: string
  validate?: Validate<T[Path<T>], T>
} & Pick<TextInputProps, "placeholder" | "secureTextEntry" | "autoComplete" | "keyboardType" | "textContentType" | "autoCapitalize" | "returnKeyType" | "onSubmitEditing">

/** A labelled text field with the web's field look (client/src/components/forms/fieldStyles.ts) */
const FormInput = <T extends FieldValues>({
  control, name, label, icon, required, errorMessage = "Required", validate, ...input
}: Props<T>) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)

  return (
    <Controller
      control={control}
      name={name}
      rules={{ required: required && errorMessage, validate }}
      render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
        <View>
          {label && <Text style={styles.label}>{label}</Text>}
          <View
            style={[
              styles.field,
              focused && styles.focused,
              focused && { boxShadow: `0 0 0 4px ${withAlpha(error ? colors.danger : colors.accent, 0.15)}` },
              error && styles.invalid,
            ]}
          >
            {icon && <Icon name={icon} size={16} color={colors.muted} />}
            <TextInput
              value={value ?? ""}
              onChangeText={onChange}
              onFocus={() => setFocused(true)}
              onBlur={() => { setFocused(false); onBlur() }}
              placeholderTextColor={withAlpha(colors.muted, 0.8)}
              selectionColor={colors.accent}
              accessibilityLabel={label}
              style={styles.input}
              {...input}
            />
          </View>
          {error?.message && <Text style={styles.error}>{error.message}</Text>}
        </View>
      )}
    />
  )
}

const useStyles = makeStyles(({ colors }) => ({
  label: { ...text.sm, fontWeight: "500", color: colors.ink, marginBottom: 6 },
  field: {
    flexDirection: "row", alignItems: "center", gap: 10, height: 44, borderRadius: 12,
    borderWidth: 1, borderColor: colors.line, backgroundColor: withAlpha(colors.raised, 0.6), paddingHorizontal: 14,
  },
  focused: { borderColor: colors.accent, backgroundColor: colors.surface },
  invalid: { borderColor: colors.danger },
  input: { flex: 1, height: "100%", fontSize: 15, color: colors.ink, padding: 0 },
  error: { ...text.xs, color: colors.danger, marginTop: 6 },
}))

export default FormInput
