import { useMutation } from "@apollo/client/react"
import { ArrowUpIcon, PlusIcon, TrashIcon } from "@radix-ui/react-icons"
import { FormProvider, type SubmitHandler, useFieldArray, useForm } from "react-hook-form"
import { toast } from "react-toastify"
import { EditPetDocument, type PetFragment } from "src/__generated__/types"
import { cn } from "src/utils/cn"
import FormActions from "../forms/FormActions"
import { fieldClass } from "../forms/fieldStyles"
import { useModal } from "../modal/modalContext"
import Button, { IconButton } from "../ui/Button"
import { CARE_LISTS, type CareField, type CareListKey, type CareRow, fromRows, toRows } from "./careLists"

type Values = { rows: CareRow[] }

type CareListFormProps = {
  columns: CareField[]
  addLabel: string
  existing: CareRow[]
  /** Saves the rows as they are in the form, empty ones included */
  save: (rows: CareRow[]) => Promise<unknown>
}

/** Edits a care list as a whole (a pet's or a kid's): add, change, reorder and remove entries, then save. */
export const CareListForm = ({ columns, addLabel, existing, save }: CareListFormProps) => {
  const blank = () => Object.fromEntries(columns.map(({ name }) => [name, ""]))

  const formMethods = useForm<Values>({ defaultValues: { rows: existing.length ? existing : [blank()] } })
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = formMethods
  const { fields, append, remove, move } = useFieldArray({ control, name: "rows" })
  const { close } = useModal()

  const onSubmit: SubmitHandler<Values> = ({ rows }) =>
    save(rows)
      .then(() => {
        toast.success("Saved")
        close()
      })
      .catch(() => toast.error("Couldn't save that"))

  return (
    <FormProvider {...formMethods}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <ol className="flex flex-col gap-3">
          {fields.map((field, index) => (
            <li key={field.id} className="rounded-xl border border-line p-3">
              <div className="grid grid-cols-2 gap-3">
                {columns.map(({ name, label, placeholder, required, wide, type }) => {
                  const id = `rows.${index}.${name}` as const
                  const error = errors.rows?.[index]?.[name]
                  return (
                    <label key={name} className={cn("flex flex-col gap-1", (wide || columns.length === 1) && "col-span-2")}>
                      <span className="text-xs font-medium text-muted">{label}</span>
                      <input
                        type={type ?? "text"}
                        {...register(id, {
                          // A row left completely empty is dropped on save, so only one with
                          // something in it needs the main field
                          validate: required
                            ? (value, { rows }) => !!value?.trim() || !Object.values(rows[index]).some((v) => v?.trim()) || `Add the ${label.toLowerCase()}`
                            : undefined,
                        })}
                        placeholder={placeholder}
                        maxLength={500}
                        aria-invalid={error ? "true" : "false"}
                        className={cn(fieldClass, "h-10 text-sm")}
                      />
                      {error && <span className="text-xs text-danger">{error.message}</span>}
                    </label>
                  )
                })}
              </div>
              <div className="mt-2 flex justify-end gap-1">
                {index > 0 && (
                  <IconButton label="Move up" onClick={() => move(index, index - 1)} className="h-8 w-8">
                    <ArrowUpIcon />
                  </IconButton>
                )}
                <IconButton label="Remove" onClick={() => remove(index)} className="h-8 w-8 hover:text-danger">
                  <TrashIcon />
                </IconButton>
              </div>
            </li>
          ))}
        </ol>
        {fields.length < 30 && (
          <Button variant="secondary" size="sm" icon={<PlusIcon />} onClick={() => append(blank())} className="self-start">
            {addLabel}
          </Button>
        )}
        <FormActions submitLabel="Save" submitting={isSubmitting} />
      </form>
    </FormProvider>
  )
}

type Props = {
  pet: PetFragment
  list: CareListKey
}

/** Edits one of a pet's care lists */
const EditCareListForm = ({ pet, list }: Props) => {
  const [editPet] = useMutation(EditPetDocument)
  const { fields, addLabel } = CARE_LISTS[list]
  return (
    <CareListForm
      columns={fields}
      addLabel={addLabel}
      existing={toRows(pet, list)}
      save={(rows) => editPet({ variables: { id: pet.id, [list]: fromRows(list, rows) } })}
    />
  )
}

export default EditCareListForm
