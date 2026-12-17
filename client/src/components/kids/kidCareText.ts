import { KID_LISTS, KID_LIST_KEYS, type KidCare, type KidListKey } from "./kidLists"
import { ageLabel } from "./kidUtils"

// Plain-text care info for a babysitter or relative who isn't on No Butler: pasted into a text, an
// email or a note on the fridge. Reads fine without any formatting. Like the care sheet, it leaves
// out a kid's birthday and parents.

type Kid = KidCare & { name: string, age?: number | null, allergies?: string | null }

const parts = (...values: (string | null | undefined)[]) => values.filter(Boolean)

const entryLine = (kid: Kid, key: KidListKey, index: number): string => {
  switch (key) {
    case "routine": {
      const { time, task } = kid.routine[index]
      return parts(time, task).join(": ")
    }
    case "medications": {
      const { name, dose, schedule, notes } = kid.medications[index]
      return parts(name, dose).join(", ") + parts(schedule, notes).map((s) => `. ${s}`).join("")
    }
    case "contacts": {
      const { role, name, phone, address, notes } = kid.contacts[index]
      return parts(parts(role, name).join(": "), phone, address).join(", ") + (notes ? ` (${notes})` : "")
    }
    case "school": {
      const { item, details } = kid.school[index]
      return parts(item, details).join(": ")
    }
    case "notes":
      return kid.notes[index]
  }
}

/** One kid's care info as plain text, leaving out sections with nothing in them */
export const kidCareText = (kid: Kid) => {
  const header = parts(kid.name.toUpperCase(), ageLabel(kid.age), kid.allergies && `ALLERGIES: ${kid.allergies}`)
  const sections = KID_LIST_KEYS.filter((key) => kid[key].length).map((key) =>
    [KID_LISTS[key].title, ...kid[key].map((_, i) => `- ${entryLine(kid, key, i)}`)].join("\n")
  )
  return [header.join("\n"), ...sections].join("\n\n")
}

/** Several kids' care info, one after another */
export const kidsCareText = (kids: Kid[], intro?: string) =>
  [...parts(intro), ...kids.map(kidCareText)].join("\n\n----------\n\n")
