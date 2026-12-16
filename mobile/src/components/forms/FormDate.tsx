import { type FieldValues, type Path, type Validate, useController, useFormContext } from "react-hook-form"
import { Text, View } from "react-native"
import { toDateInput } from "@/utils/dateUtils"
import DateField from "./DateField"
import FieldError from "./FieldError"
import { useFieldStyles } from "./fieldStyles"

type Props<T extends FieldValues> = {
  name: Path<T>
  label?: string
  required?: boolean
  errorMessage?: string
  validate?: Validate<T[Path<T>], T>
  description?: string
  /** Dates default to today at the earliest; set this for dates in the past (a birthday) */
  allowPast?: boolean
  /** "YYYY-MM-DD": the latest day that can be picked */
  max?: string
  /** A time of day ("HH:MM") instead */
  mode?: "date" | "time"
}

/** A labelled DateField bound to a react-hook-form field, as the web's FormInput type="date" */
const FormDate = <T extends FieldValues>({ name, label, description, required, errorMessage = "Required", validate, allowPast, max, mode = "date" }: Props<T>) => {
  const styles = useFieldStyles()
  const { control } = useFormContext<T>()
  const { field, fieldState: { error } } = useController({ control, name, rules: { required: required && errorMessage, validate } })
  return (
    <View>
      {label && <Text style={styles.label}>{label}</Text>}
      {description && <Text style={styles.description}>{description}</Text>}
      <DateField
        value={field.value}
        onChange={field.onChange}
        mode={mode}
        min={allowPast || mode === "time" ? undefined : toDateInput(new Date())}
        max={max}
        clearable={!required}
        accessibilityLabel={label}
        invalid={!!error}
      />
      <FieldError message={error?.message} />
    </View>
  )
}

export default FormDate
