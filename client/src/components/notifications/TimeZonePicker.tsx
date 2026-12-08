import { CheckIcon, MagnifyingGlassIcon } from "@radix-ui/react-icons"
import { useMemo, useState } from "react"
import { cn } from "src/utils/cn"
import { describeTimeZone, searchTimeZones } from "src/utils/timeZones"
import { fieldClass, labelClass } from "../forms/fieldStyles"
import Button from "../ui/Button"

type Props = {
  /** The account's time zone; null until a device has reported one (treated as UTC) */
  value?: string | null
  /** Chosen by hand, rather than following the device */
  manual: boolean
  deviceZone: string
  /** manual false: follow the device (deviceZone) from now on */
  onChoose: (zone: string, manual: boolean) => void
}

const OPTION_CLASS =
  "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-raised"

/** The time zone reminders follow: this device's automatically, or one chosen from the list */
const TimeZonePicker = ({ value, manual, deviceZone, onChoose }: Props) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const current = describeTimeZone(value ?? "UTC")
  const device = describeTimeZone(deviceZone)

  const matches = useMemo(() => {
    return open ? searchTimeZones(query) : []
  }, [open, query])

  const choose = (zone: string, isManual: boolean) => {
    onChoose(zone, isManual)
    setOpen(false)
    setQuery("")
  }

  return (
    <div>
      <p className={labelClass}>Time zone</p>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm">{current.label}</p>
          <p className="text-xs text-muted">
            {manual ? "Chosen by you" : "Automatic, from the device you last opened Housemate on"}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Cancel" : "Change"}
        </Button>
      </div>

      {open && (
        <div className="mt-3 rounded-xl border border-line p-2">
          <div className="relative mb-2">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className={cn(fieldClass, "pl-10")}
              placeholder="Search by city or time zone"
              aria-label="Search time zones"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          <ul className="max-h-64 overflow-y-auto" role="listbox" aria-label="Time zones">
            {!query && (
              <li>
                <button type="button" role="option" aria-selected={!manual} className={OPTION_CLASS} onClick={() => choose(deviceZone, false)}>
                  <span>
                    <span className="block font-medium">Automatic</span>
                    <span className="block text-xs text-muted">This device: {device.label}</span>
                  </span>
                  {!manual && <CheckIcon className="h-4 w-4 shrink-0 text-accent" />}
                </button>
              </li>
            )}
            {matches.map((zone) => {
              const selected = manual && zone.id === value
              return (
                <li key={zone.id}>
                  <button type="button" role="option" aria-selected={selected} className={OPTION_CLASS} onClick={() => choose(zone.id, true)}>
                    <span className="min-w-0 truncate">{zone.label}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                      {zone.offset}
                      {selected && <CheckIcon className="h-4 w-4 text-accent" />}
                    </span>
                  </button>
                </li>
              )
            })}
            {query && matches.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted">No matching time zones</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

export default TimeZonePicker
