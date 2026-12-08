import { LockClosedIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import { type FieldValues, useController } from "react-hook-form"
import { cn } from "src/utils/cn"
import { labelClass } from "src/components/forms/fieldStyles"

const OPTIONS: { value: boolean, label: string, icon?: ReactNode }[] = [
  { value: false, label: "Everyone in this household" },
  { value: true, label: "Only me", icon: <LockClosedIcon className="h-3.5 w-3.5" /> },
]

/** "Who can see it": shared with the household (the default) or private. Bound to the form's `private` field. */
const VisibilityToggle = () => {
  const { field } = useController<FieldValues>({ name: "private", defaultValue: false })

  return (
    <div>
      <p id="visibility-label" className={labelClass}>Who can see it</p>
      <div
        role="radiogroup"
        aria-labelledby="visibility-label"
        className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised/60 p-1"
      >
        {OPTIONS.map(({ value, label, icon }) => {
          const selected = !!field.value === value
          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => field.onChange(value)}
              className={cn(
                "flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-center text-sm leading-tight font-medium transition-colors",
                selected ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"
              )}
            >
              {icon}
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default VisibilityToggle
