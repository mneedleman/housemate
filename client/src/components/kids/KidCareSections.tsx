import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"
import Badge from "../ui/Badge"
import Avatar from "../ui/Avatar"
import Card from "../ui/Card"
import { Section } from "../pets/PetSections"
import { mapsUrl } from "../pets/petUtils"
import { KID_LISTS, KID_LIST_KEYS, type KidCare, type KidListKey } from "./kidLists"
import { ageLabel } from "./kidUtils"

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

const listBody = (kid: KidCare, key: KidListKey) => {
  switch (key) {
    case "routine":
      return kid.routine.map((r, i) => <Row key={i} lead={r.time} title={r.task} />)
    case "medications":
      return kid.medications.map((m, i) => (
        <Row key={i} title={<><span className="font-medium">{m.name}</span>{m.dose && ` · ${m.dose}`}</>} detail={joined(m.schedule, m.notes)} />
      ))
    case "school":
      return kid.school.map((s, i) => <Row key={i} lead={s.item} title={s.details} />)
    case "contacts":
      return kid.contacts.map((c, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            {c.role && <p className="text-xs font-medium text-muted">{c.role}</p>}
            <p className="text-sm font-medium">{c.name}</p>
            {c.address && (
              <a href={mapsUrl(c.address)} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-xs text-accent hover:underline">
                {c.address}
              </a>
            )}
            {c.notes && <p className="mt-0.5 text-xs text-muted">{c.notes}</p>}
          </div>
          {c.phone && (
            <a href={`tel:${c.phone}`} className="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft">
              {c.phone}
            </a>
          )}
        </li>
      ))
    case "notes":
      return kid.notes.map((n, i) => <li key={i} className="ml-5 list-disc py-1 marker:text-muted">{n}</li>)
  }
}

export const KidHeader = ({ kid, children }: { kid: { name: string, age?: number | null, allergies?: string | null }, children?: ReactNode }) => (
  <Card className="flex flex-wrap items-center gap-4 p-4">
    <Avatar name={kid.name} className="h-12 w-12 text-sm" />
    <div className="min-w-0 flex-1">
      <h2 className="truncate text-xl font-semibold tracking-tight">{kid.name}</h2>
      {ageLabel(kid.age) && <p className="text-sm text-muted">{ageLabel(kid.age)}</p>}
      {kid.allergies && (
        <Badge tone="warn" className="mt-1.5 whitespace-normal" icon={<ExclamationTriangleIcon className="h-3 w-3 shrink-0" />}>
          Allergies: {kid.allergies}
        </Badge>
      )}
    </div>
    {children}
  </Card>
)

type Props = {
  kid: KidCare
  /** Shows an Edit button on each section; leave out for a read-only view (the care sheet) */
  onEdit?: (list: KidListKey) => void
}

/** A kid's care info, section by section. Read-only sections with nothing in them are left out. */
const KidCareSections = ({ kid, onEdit }: Props) => (
  <div className="grid items-start gap-4 lg:grid-cols-2">
    {KID_LIST_KEYS.filter((key) => onEdit || kid[key].length).map((key) => {
      const { icon, title } = KID_LISTS[key]
      return (
        <Section key={key} icon={icon} title={title} empty={!kid[key].length} onEdit={onEdit && (() => onEdit(key))}>
          <ul className={key === "notes" ? "px-4 py-2 text-sm" : "divide-y divide-line"}>{listBody(kid, key)}</ul>
        </Section>
      )
    })}
  </div>
)

export default KidCareSections
