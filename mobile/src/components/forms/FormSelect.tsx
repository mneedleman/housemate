import { type FieldValues, type Path, type PathValue, useController, useFormContext } from "react-hook-form"
import { Text, View } from "react-native"
import FieldError from "./FieldError"
import { useFieldStyles } from "./fieldStyles"
import Select, { type SelectOption } from "./Select"

type Props<T extends FieldValues> = {
  name: Path<T>
  label?: string
  placeholder?: string
  required?: boolean
  errorMessage?: string
  options: SelectOption<PathValue<T, Path<T>> & (string | number)>[]
}

/** A labelled Select bound to a react-hook-form field (inside a FormProvider) */
const FormSelect = <T extends FieldValues>({ name, label, placeholder, required, errorMessage = "Required", options }: Props<T>) => {
  const styles = useFieldStyles()
  const { control } = useFormContext<T>()
  const { field, fieldState: { error } } = useController({ control, name, rules: { required: required && errorMessage } })
  return (
    <View>
      {label && <Text style={styles.label}>{label}</Text>}
      <Select
        value={field.value}
        options={options}
        onChange={field.onChange}
        placeholder={placeholder}
        accessibilityLabel={label}
        title={label}
        invalid={!!error}
      />
      <FieldError message={error?.message} />
    </View>
  )
}

export default FormSelect
