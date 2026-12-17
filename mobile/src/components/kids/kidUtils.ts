import { CombinedGraphQLErrors } from "@apollo/client"

/** "$1.50" */
export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 })

/** "1 point", "12 points" */
export const pointsLabel = (points: number) => `${points} ${points === 1 ? "point" : "points"}`

/** "8 years old", or nothing without a birthday */
export const ageLabel = (age?: number | null) =>
  age === null || age === undefined ? undefined : age < 1 ? "Under 1" : `${age} ${age === 1 ? "year" : "years"} old`

/** Shown next to a kid's name: the start of it, so a long one stays readable on a big button */
export const kidName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/** The server's message for a refused change ("Only their parents can…"), or a fallback */
export const errorText = (error: unknown, fallback: string) =>
  CombinedGraphQLErrors.is(error) ? error.message : fallback
