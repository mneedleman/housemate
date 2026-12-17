import { BackpackIcon, MobileIcon, ReaderIcon, SunIcon, TimerIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import type { CareField, CareRow } from "../pets/careLists"

/** The care info a kid's page shows, and a babysitter's care sheet; edited a whole list at a time. */
export type KidListKey = "routine" | "medications" | "contacts" | "school" | "notes"

type KidList = {
  title: string
  icon: ReactNode
  addLabel: string
  description: string
  fields: CareField[]
}

export const KID_LISTS: Record<KidListKey, KidList> = {
  routine: {
    title: "Daily routine",
    icon: <SunIcon />,
    addLabel: "Add to routine",
    description: "Meals, naps, bath and bedtime: what a normal day looks like.",
    fields: [
      { name: "time", label: "When", placeholder: "7:30 PM" },
      { name: "task", label: "What", placeholder: "Bedtime, after one story", required: true },
    ],
  },
  medications: {
    title: "Medications",
    icon: <TimerIcon />,
    addLabel: "Add medication",
    description: "Doses and timing, and where they're kept.",
    fields: [
      { name: "name", label: "Medication", placeholder: "Children's Zyrtec", required: true },
      { name: "dose", label: "Dose", placeholder: "5 ml" },
      { name: "schedule", label: "When", placeholder: "Once daily, at breakfast", wide: true },
      { name: "notes", label: "Notes", placeholder: "EpiPen is in the kitchen drawer", wide: true },
    ],
  },
  contacts: {
    title: "Doctor & emergency contacts",
    icon: <MobileIcon />,
    addLabel: "Add contact",
    description: "Who to call if something's wrong.",
    fields: [
      { name: "role", label: "Who they are", placeholder: "Pediatrician" },
      { name: "name", label: "Name", placeholder: "Dr. Rivera, Oak Street Pediatrics", required: true },
      { name: "address", label: "Address", placeholder: "88 Oak St, Springfield", wide: true },
      { name: "phone", label: "Phone", placeholder: "(555) 310-4471", type: "tel" },
      { name: "notes", label: "Notes", placeholder: "After hours line too" },
    ],
  },
  school: {
    title: "School & pickup",
    icon: <BackpackIcon />,
    addLabel: "Add detail",
    description: "School, pickup times and places, after-school activities.",
    fields: [
      { name: "item", label: "What", placeholder: "Pickup", required: true },
      { name: "details", label: "Details", placeholder: "3:15 at the side gate", wide: true },
    ],
  },
  notes: {
    title: "House rules",
    icon: <ReaderIcon />,
    addLabel: "Add rule",
    description: "Screen time, snacks, bedtime: anything a babysitter should know.",
    fields: [
      { name: "text", label: "Rule", placeholder: "No screens after 7 PM", required: true, wide: true },
    ],
  },
}

export const KID_LIST_KEYS = Object.keys(KID_LISTS) as KidListKey[]

type KidCare = {
  routine: readonly { task: string, time?: string | null }[]
  medications: readonly { name: string, dose?: string | null, schedule?: string | null, notes?: string | null }[]
  contacts: readonly { name: string, role?: string | null, phone?: string | null, address?: string | null, notes?: string | null }[]
  school: readonly { item: string, details?: string | null }[]
  notes: readonly string[]
}

export const toKidRows = (kid: KidCare, key: KidListKey): CareRow[] =>
  key === "notes"
    ? kid.notes.map((text) => ({ text }))
    : (kid[key] as readonly Record<string, string | null | undefined>[]).map((entry) =>
      Object.fromEntries(KID_LISTS[key].fields.map(({ name }) => [name, entry[name] ?? ""]))
    )

export const fromKidRows = (key: KidListKey, rows: CareRow[]) => {
  const filled = rows.filter((row) => Object.values(row).some((value) => value?.trim()))
  return key === "notes" ? filled.map((row) => row.text) : filled
}

export type { KidCare }
