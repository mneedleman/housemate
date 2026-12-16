import { WEB_URL } from "@/lib/config"
import type { CreatePetMutationVariables, Species } from "@/__generated__/types"

export const SPECIES: { value: Species, label: string, emoji: string }[] = [
  { value: "dog", label: "Dog", emoji: "🐶" },
  { value: "cat", label: "Cat", emoji: "🐱" },
  { value: "bird", label: "Bird", emoji: "🐦" },
  { value: "fish", label: "Fish", emoji: "🐟" },
  { value: "reptile", label: "Reptile", emoji: "🦎" },
  { value: "small", label: "Small animal", emoji: "🐹" },
  { value: "other", label: "Other", emoji: "🐾" },
]

export const speciesInfo = (species: Species) => SPECIES.find((s) => s.value === species) ?? SPECIES[SPECIES.length - 1]

/** A calendar date ("2026-12-20") at local midnight; new Date() alone would read it as UTC */
export const localDate = (iso: string) => new Date(`${iso}T00:00:00`)

/** "3 years", "8 months": from an ISO date */
export const ageFrom = (birthday?: string | null) => {
  if (!birthday) return undefined
  const born = localDate(birthday)
  const now = new Date()
  const months = (now.getFullYear() - born.getFullYear()) * 12 + now.getMonth() - born.getMonth() - (now.getDate() < born.getDate() ? 1 : 0)
  if (months < 1) return "Under a month"
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"}`
  const years = Math.floor(months / 12)
  return `${years} ${years === 1 ? "year" : "years"}`
}

/** "Golden Retriever · 7 years" */
export const petSummary = ({ species, breed, birthday }: { species: Species, breed?: string | null, birthday?: string | null }) =>
  [breed || speciesInfo(species).label, ageFrom(birthday)].filter(Boolean).join(" · ")

/** Directions to an address: opens the maps app on phones, Google Maps in a browser */
export const mapsUrl = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`

/** The page a sitter opens: on the web, so it works without the app or an account */
export const careSheetUrl = (shareToken: string) => `${WEB_URL}/care/${shareToken}`

export type PetValues = CreatePetMutationVariables

/** Blank optional fields as null, so editing can clear them */
export const cleanPetValues = (values: PetValues): PetValues => ({
  ...values,
  breed: values.breed || null,
  birthday: values.birthday || null,
  weight: values.weight || null,
  allergies: values.allergies || null,
  microchip: values.microchip || null,
})
