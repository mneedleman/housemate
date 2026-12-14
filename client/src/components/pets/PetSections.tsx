import { ExclamationTriangleIcon, InfoCircledIcon, Pencil1Icon } from "@radix-ui/react-icons"
import type { PropsWithChildren, ReactNode } from "react"
import type { PetFragment } from "src/__generated__/types"
import Badge from "../ui/Badge"
import Button from "../ui/Button"
import Card from "../ui/Card"
import { CARE_LISTS, type CareListKey } from "./careLists"
import PetAvatar from "./PetAvatar"
import { ageFrom, mapsUrl, petSummary, speciesInfo } from "./petUtils"

type SectionProps = {
  icon: ReactNode
  title: string
  empty?: boolean
  onEdit?: () => void
}

export const Section = ({ icon, title, empty, onEdit, children }: PropsWithChildren<SectionProps>) => (
  <Card className="overflow-hidden">
    <div className="flex items-center gap-2 border-b border-line py-1.5 pr-1.5 pl-4">
      <h2 className="flex min-h-9 flex-1 items-center gap-2 text-sm font-semibold [&>svg]:h-4 [&>svg]:w-4 [&>svg]:text-muted">
        {icon}
        {title}
      </h2>
      {onEdit && (
        <Button variant="ghost" size="sm" icon={<Pencil1Icon />} onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`}>
          Edit
        </Button>
      )}
    </div>
    {empty ? <p className="px-4 py-4 text-sm text-muted">Nothing added yet</p> : children}
  </Card>
)

const Row = ({ lead, title, detail }: { lead?: ReactNode, title: ReactNode, detail?: ReactNode }) => (
  <li className="flex gap-3 px-4 py-3">
    {lead && <span className="w-20 shrink-0 text-sm font-medium text-muted">{lead}</span>}
    <div className="min-w-0 flex-1">
      <p className="text-sm">{title}</p>
      {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
    </div>
  </li>
)

const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(". ") || undefined

const listBody = (pet: PetFragment, key: CareListKey) => {
  switch (key) {
    case "feeding":
      return pet.feeding.map((f, i) => (
        <Row key={i} lead={f.time} title={<>{f.amount && <span className="font-medium">{f.amount} </span>}{f.food}</>} detail={f.notes} />
      ))
    case "medications":
      return pet.medications.map((m, i) => (
        <Row key={i} title={<><span className="font-medium">{m.name}</span>{m.dose && ` · ${m.dose}`}</>} detail={joined(m.schedule, m.notes)} />
      ))
    case "routine":
      return pet.routine.map((r, i) => <Row key={i} lead={r.time} title={r.task} />)
    case "supplies":
      return pet.supplies.map((s, i) => <Row key={i} lead={s.item} title={s.where} />)
    case "contacts":
      return pet.contacts.map((c, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            {c.role && <p className="text-xs font-medium text-muted">{c.role}</p>}
            <p className="text-sm font-medium">{c.name}</p>
            {c.address && (
              <a
                href={mapsUrl(c.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 block text-xs text-accent hover:underline"
              >
                {c.address}
              </a>
            )}
            {c.notes && <p className="mt-0.5 text-xs text-muted">{c.notes}</p>}
          </div>
          {c.phone && (
            <a
              href={`tel:${c.phone}`}
              className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft"
            >
              {c.phone}
            </a>
          )}
        </li>
      ))
    case "notes":
      return pet.notes.map((n, i) => <li key={i} className="ml-5 list-disc py-1 marker:text-muted">{n}</li>)
  }
}

export const PetHeader = ({ pet }: { pet: PetFragment }) => (
  <Card className="flex items-center gap-4 p-4">
    <PetAvatar species={pet.species} size="lg" />
    <div className="min-w-0 flex-1">
      <h2 className="truncate text-xl font-semibold tracking-tight">{pet.name}</h2>
      <p className="truncate text-sm text-muted">{petSummary(pet)}</p>
      {pet.allergies && (
        <Badge tone="warn" className="mt-1.5 whitespace-normal" icon={<ExclamationTriangleIcon className="h-3 w-3 shrink-0" />}>
          Allergies: {pet.allergies}
        </Badge>
      )}
    </div>
  </Card>
)

type Props = {
  pet: PetFragment
  /** Shows an Edit button on each section; leave out for a read-only view (the care sheet) */
  onEdit?: (section: CareListKey | "details") => void
}

/** Everything about a pet, section by section. Read-only sections with nothing in them are left out. */
const PetSections = ({ pet, onEdit }: Props) => {
  const facts = [
    ["Species", speciesInfo(pet.species).label],
    ["Breed", pet.breed],
    ["Age", ageFrom(pet.birthday)],
    ["Weight", pet.weight],
    ["Microchip", pet.microchip],
  ].filter(([, value]) => value)

  const lists = (Object.keys(CARE_LISTS) as CareListKey[]).filter((key) => onEdit || pet[key].length)

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {lists.map((key) => {
          const { icon, title } = CARE_LISTS[key]
          return (
            <Section key={key} icon={icon} title={title} empty={!pet[key].length} onEdit={onEdit && (() => onEdit(key))}>
              <ul className={key === "notes" ? "px-4 py-2 text-sm" : "divide-y divide-line"}>{listBody(pet, key)}</ul>
            </Section>
          )
        })}
      </div>

      <Section icon={<InfoCircledIcon />} title="Details" onEdit={onEdit && (() => onEdit("details"))}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-sm font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  )
}

export default PetSections
