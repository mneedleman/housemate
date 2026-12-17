import { useMutation, useQuery } from "@apollo/client/react"
import { Cross2Icon, PersonIcon, PlusIcon } from "@radix-ui/react-icons"
import { toast } from "react-toastify"
import { type ChildFragment, HouseholdsDocument, SetChildGuardianDocument } from "src/__generated__/types"
import { firstName } from "src/utils/stringUtils"
import { useAuth } from "../auth/authContext"
import { Section } from "../pets/PetSections"
import Avatar from "../ui/Avatar"
import Button, { IconButton } from "../ui/Button"

/** A kid's parents in your households; parents can add or remove one (keeping at least one). */
const ParentsSection = ({ kid, householdId }: { kid: ChildFragment, householdId: string }) => {
  const { currentUser } = useAuth()
  const { data } = useQuery(HouseholdsDocument)
  const [setGuardian, { loading }] = useMutation(SetChildGuardianDocument)
  const household = data?.households?.find((h) => h.id === householdId)
  const guardianIds = new Set(kid.guardians.map((g) => g.id))
  const candidates = (household?.users ?? []).filter((member) => !member.isChild && !guardianIds.has(member.id))
  const nameOf = (person: { id: string, name?: string | null, email: string }) =>
    person.id === currentUser?.id ? "You" : firstName(person.name) || person.email

  const change = (person: { id: string, name?: string | null, email: string }, guardian: boolean) =>
    setGuardian({ variables: { id: kid.id, userId: person.id, guardian, householdId } })
      .then(() => toast.success(guardian ? `${nameOf(person)} is now one of ${kid.name}'s parents` : `${nameOf(person)} is no longer listed as a parent`))
      .catch((error: Error) => toast.error(error.message || "Couldn't change that"))

  return (
    <Section icon={<PersonIcon />} title="Parents">
      <ul className="divide-y divide-line">
        {kid.guardians.map((guardian) => (
          <li key={guardian.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={guardian.name} email={guardian.email} size="sm" />
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{nameOf(guardian)}</p>
            {kid.isMine && kid.guardians.length > 1 && (
              <IconButton label={`Remove ${nameOf(guardian)} as a parent`} onClick={() => change(guardian, false)} className="-my-2 -mr-2 hover:text-danger">
                <Cross2Icon className="h-4 w-4" />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {kid.isMine && candidates.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
          {candidates.map((member) => (
            <Button key={member.id} variant="secondary" size="sm" icon={<PlusIcon />} loading={loading} onClick={() => change(member, true)}>
              {nameOf(member)}
            </Button>
          ))}
        </div>
      )}
      <p className="border-t border-line px-4 py-3 text-xs text-muted">
        Parents get reminders about {kid.name}'s tasks and are asked to check what they tick off.
      </p>
    </Section>
  )
}

export default ParentsSection
