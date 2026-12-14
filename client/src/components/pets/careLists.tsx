import { ArchiveIcon, ClockIcon, MobileIcon, ReaderIcon, SunIcon, TimerIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import type { PetFragment } from "src/__generated__/types"

/** A pet's care lists: each is shown as a section on its page and edited a whole list at a time. */
export type CareListKey = "feeding" | "medications" | "routine" | "contacts" | "supplies" | "notes"

export type CareField = {
  name: string
  label: string
  placeholder?: string
  /** The field every entry needs (the API refuses entries without it) */
  required?: boolean
  /** Takes the whole row rather than half of it */
  wide?: boolean
  type?: "text" | "tel"
}

type CareList = {
  title: string
  icon: ReactNode
  /** Says what an entry is: "Add meal" */
  addLabel: string
  description: string
  fields: CareField[]
}

export const CARE_LISTS: Record<CareListKey, CareList> = {
  feeding: {
    title: "Feeding",
    icon: <ClockIcon />,
    addLabel: "Add meal",
    description: "What they eat, how much and when.",
    fields: [
      { name: "time", label: "When", placeholder: "7:00 AM" },
      { name: "amount", label: "How much", placeholder: "2 cups" },
      { name: "food", label: "Food", placeholder: "Salmon & rice kibble", required: true, wide: true },
      { name: "notes", label: "Notes", placeholder: "Add a spoon of pumpkin", wide: true },
    ],
  },
  medications: {
    title: "Medications",
    icon: <TimerIcon />,
    addLabel: "Add medication",
    description: "Doses, timing and any tricks for getting them down.",
    fields: [
      { name: "name", label: "Medication", placeholder: "Apoquel", required: true },
      { name: "dose", label: "Dose", placeholder: "16 mg tablet" },
      { name: "schedule", label: "When", placeholder: "Once daily with breakfast", wide: true },
      { name: "notes", label: "Notes", placeholder: "Hide it in a piece of cheese", wide: true },
    ],
  },
  routine: {
    title: "Daily routine",
    icon: <SunIcon />,
    addLabel: "Add to routine",
    description: "Walks, litter, play: what a normal day looks like.",
    fields: [
      { name: "time", label: "When", placeholder: "6:45 AM" },
      { name: "task", label: "What", placeholder: "Walk around the block", required: true },
    ],
  },
  contacts: {
    title: "Vet & emergency contacts",
    icon: <MobileIcon />,
    addLabel: "Add contact",
    description: "Who to call if something's wrong.",
    fields: [
      { name: "role", label: "Who they are", placeholder: "Vet" },
      { name: "name", label: "Name", placeholder: "Maple Street Animal Hospital", required: true },
      { name: "address", label: "Address", placeholder: "412 Maple St, Springfield", wide: true },
      { name: "phone", label: "Phone", placeholder: "(555) 214-8890", type: "tel" },
      { name: "notes", label: "Notes", placeholder: "Open Mon–Sat, 8am–6pm" },
    ],
  },
  supplies: {
    title: "Where things are",
    icon: <ArchiveIcon />,
    addLabel: "Add item",
    description: "Food, leash, meds, carrier…",
    fields: [
      { name: "item", label: "What", placeholder: "Leash & poop bags", required: true },
      { name: "where", label: "Where", placeholder: "Hook by the back door" },
    ],
  },
  notes: {
    title: "Good to know",
    icon: <ReaderIcon />,
    addLabel: "Add note",
    description: "Quirks, house rules, anything a sitter should know.",
    fields: [
      { name: "text", label: "Note", placeholder: "Not allowed on the couch", required: true, wide: true },
    ],
  },
}

export const CARE_LIST_KEYS = Object.keys(CARE_LISTS) as CareListKey[]

export type CareRow = Record<string, string>

/** A list as editable rows; notes are plain strings, so they're wrapped as { text } */
export const toRows = (pet: PetFragment, key: CareListKey): CareRow[] =>
  key === "notes"
    ? pet.notes.map((text) => ({ text }))
    : (pet[key] as Record<string, string | null>[]).map((entry) =>
      Object.fromEntries(CARE_LISTS[key].fields.map(({ name }) => [name, entry[name] ?? ""]))
    )

/** Rows back to what editPet takes, leaving out rows with nothing in them */
export const fromRows = (key: CareListKey, rows: CareRow[]) => {
  const filled = rows.filter((row) => Object.values(row).some((value) => value?.trim()))
  return key === "notes" ? filled.map((row) => row.text) : filled
}
