import { useState } from "react"
import { type FieldValues, type Path, useController, useFormContext, type Validate } from "react-hook-form"
import { Text, TextInput, type TextInputProps, View } from "react-native"
import { useTheme, withAlpha } from "@/lib/theme"
import Icon, { type IconName } from "../ui/Icon"
import FieldError from "./FieldError"
import { useFieldStyles } from "./fieldStyles"

type Props<T extends FieldValues> = {
  name: Path<T>
  label?: string
  description?: string
  icon?: IconName
  required?: boolean
  /** Shown when a required field is left empty */
  errorMessage?: string
  validate?: Validate<T[Path<T>], T>
  /** Several lines, like the web's TextAreaInput */
  multiline?: boolean
} & Pick<TextInputProps, "placeholder" | "secureTextEntry" | "autoComplete" | "keyboardType" | "textContentType"
  | "autoCapitalize" | "returnKeyType" | "onSubmitEditing" | "maxLength" | "autoFocus" | "editable">

/** A labelled text field with the web's field look. Use inside a react-hook-form FormProvider. */
const FormInput = <T extends FieldValues>({
  name, label, description, icon, required, errorMessage = "Required", validate, multiline, editable = true, ...input
}: Props<T>) => {
  const styles = useFieldStyles()
  const { colors } = useTheme()
  const { control } = useFormContext<T>()
  const { field: { value, onChange, onBlur }, fieldState: { error } } =
    useController({ control, name, rules: { required: required && errorMessage, validate } })
  const [focused, setFocused] = useState(false)

  return (
    <View>
      {label && <Text style={[styles.label, !editable && { color: colors.muted }]}>{label}</Text>}
      {description && <Text style={styles.description}>{description}</Text>}
      <View
        style={[
          styles.field,
          focused && styles.focused,
          focused && { boxShadow: `0 0 0 4px ${withAlpha(error ? colors.danger : colors.accent, 0.15)}` },
          error && styles.invalid,
          !editable && styles.disabled,
        ]}
      >
        {icon && <Icon name={icon} size={16} color={colors.muted} />}
        <TextInput
          value={value == null ? "" : String(value)}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); onBlur() }}
          placeholderTextColor={withAlpha(colors.muted, 0.8)}
          selectionColor={colors.accent}
          accessibilityLabel={label}
          multiline={multiline}
          editable={editable}
          style={[styles.input, multiline && styles.multiline]}
          {...input}
        />
      </View>
      <FieldError message={error?.message} />
    </View>
  )
}

export default FormInput
