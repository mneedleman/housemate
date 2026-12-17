import { useMutation } from "@apollo/client/react"
import { FormProvider, useFieldArray, useForm } from "react-hook-form"
import { View } from "react-native"
import { EditPetDocument, type PetFragment } from "@/__generated__/types"
import { makeStyles } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import { useModal } from "../modal/modalContext"
import { toast } from "../toast/toast"
import Button, { IconButton } from "../ui/Button"
import { CARE_LISTS, type CareField, type CareListKey, type CareRow, fromRows, toRows } from "./careLists"

type Values = { rows: CareRow[] }

type FormProps = {
  columns: CareField[]
  addLabel: string
  existing: CareRow[]
  /** Saves the rows (empty ones are dropped by whoever saves them) */
  save: (rows: CareRow[]) => Promise<unknown>
}

/**
 * Edits a care list as a whole: add, change, reorder and remove entries, then save. A pet's lists
 * and a kid's use it.
 */
export const CareListForm = ({ columns, addLabel, existing, save }: FormProps) => {
  const styles = useStyles()
  const blank = () => Object.fromEntries(columns.map(({ name }) => [name, ""]))

  const formMethods = useForm<Values>({ defaultValues: { rows: existing.length ? existing : [blank()] } })
  const { control, handleSubmit, formState: { isSubmitting } } = formMethods
  const { fields, append, remove, move } = useFieldArray({ control, name: "rows" })
  const { close } = useModal()

  const submit = handleSubmit(({ rows }) =>
    save(rows)
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch(() => toast.error("Couldn't save that")))

  return (
    <FormProvider {...formMethods}>
      <View style={styles.form}>
        {fields.map((field, index) => (
          <View key={field.id} style={styles.entry}>
            <View style={styles.grid}>
              {columns.map(({ name, label, placeholder, required, wide, type }) => (
                <View key={name} style={wide || columns.length === 1 ? styles.wide : styles.half}>
                  <FormInput<Values>
                    name={`rows.${index}.${name}`}
                    label={label}
                    placeholder={placeholder}
                    maxLength={500}
                    keyboardType={type === "tel" ? "phone-pad" : undefined}
                    // A row left completely empty is dropped on save, so only one with something
                    // in it needs the main field
                    validate={required
                      ? (value, { rows }) => !!String(value ?? "").trim() || !Object.values(rows[index]).some((v) => v?.trim()) || `Add the ${label.toLowerCase()}`
                      : undefined}
                  />
                </View>
              ))}
            </View>
            <View style={styles.rowActions}>
              {index > 0 && <IconButton icon="ArrowUp" size={15} label="Move up" onPress={() => move(index, index - 1)} style={styles.small} />}
              <IconButton icon="Trash" size={15} label="Remove" onPress={() => remove(index)} style={styles.small} />
            </View>
          </View>
        ))}
        {fields.length < 30 && (
          <Button variant="secondary" size="sm" icon="Plus" onPress={() => append(blank())}>{addLabel}</Button>
        )}
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => submit()} />
      </View>
    </FormProvider>
  )
}

/** Edits one of a pet's care lists */
const EditCareListForm = ({ pet, list }: { pet: PetFragment, list: CareListKey }) => {
  const [editPet] = useMutation(EditPetDocument)
  const { fields, addLabel } = CARE_LISTS[list]
  return (
    <CareListForm columns={fields} addLabel={addLabel} existing={toRows(pet, list)}
      save={(rows) => editPet({ variables: { id: pet.id, [list]: fromRows(list, rows) } })} />
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  entry: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  wide: { width: "100%" },
  half: { flexGrow: 1, flexBasis: "40%" },
  rowActions: { flexDirection: "row", justifyContent: "flex-end", gap: 4, marginTop: 8 },
  small: { width: 32, height: 32 },
}))

export default EditCareListForm
