import type { PetFragment } from "src/__generated__/types"
import { CARE_LISTS, CARE_LIST_KEYS, type CareListKey } from "./careLists"
import { localDate, petSummary } from "./petUtils"

// Plain-text care info, for sitters who aren't on Housemate: pasted into a text, an email or a
// note on the fridge. Reads fine without any formatting.

const parts = (...values: (string | null | undefined)[]) => values.filter(Boolean)

const entryLine = (pet: PetFragment, key: CareListKey, index: number): string => {
  switch (key) {
    case "feeding": {
      const { time, amount, food, notes } = pet.feeding[index]
      return parts(parts(time).join(""), parts(amount, food).join(" ")).join(": ") + (notes ? ` (${notes})` : "")
    }
    case "medications": {
      const { name, dose, schedule, notes } = pet.medications[index]
      return parts(name, dose).join(", ") + parts(schedule, notes).map((s) => `. ${s}`).join("")
    }
    case "routine": {
      const { time, task } = pet.routine[index]
      return parts(time, task).join(": ")
    }
    case "contacts": {
      const { role, name, phone, address, notes } = pet.contacts[index]
      return parts(parts(role, name).join(": "), phone, address).join(", ") + (notes ? ` (${notes})` : "")
    }
    case "supplies": {
      const { item, where } = pet.supplies[index]
      return parts(item, where).join(": ")
    }
    case "notes":
      return pet.notes[index]
  }
}

/** One pet's care info as plain text, leaving out sections with nothing in them */
export const petCareText = (pet: PetFragment) => {
  const header = parts(
    pet.name.toUpperCase(),
    petSummary(pet),
    pet.allergies && `ALLERGIES: ${pet.allergies}`,
  )

  const sections = CARE_LIST_KEYS.filter((key) => pet[key].length).map((key) =>
    [CARE_LISTS[key].title, ...pet[key].map((_, i) => `- ${entryLine(pet, key, i)}`)].join("\n")
  )

  const details = parts(
    pet.birthday && `Birthday: ${localDate(pet.birthday).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}`,
    pet.weight && `Weight: ${pet.weight}`,
    pet.microchip && `Microchip: ${pet.microchip}`,
  )
  if (details.length) sections.push(["Details", ...details.map((d) => `- ${d}`)].join("\n"))

  return [header.join("\n"), ...sections].join("\n\n")
}

/** Several pets' care info, one after another */
export const petsCareText = (pets: PetFragment[], intro?: string) =>
  [...parts(intro), ...pets.map(petCareText)].join("\n\n----------\n\n")
