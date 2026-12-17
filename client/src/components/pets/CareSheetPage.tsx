import { useQuery } from "@apollo/client/react"
import { useParams } from "react-router"
import { CareSheetDocument } from "src/__generated__/types"
import { shortDate } from "src/utils/dateUtils"
import AuthLayout from "../auth/AuthLayout"
import Logo from "../layout/Logo"
import Card from "../ui/Card"
import KidCareSections, { KidHeader } from "../kids/KidCareSections"
import PetSections, { PetHeader } from "./PetSections"
import { localDate } from "./petUtils"

/**
 * What a sitter sees from the link they were sent: every pet's and kid's care info, read-only.
 * Works signed in or out, until the day after the trip ends (with kids on it, until it ends).
 */
const CareSheetPage = () => {
  const { token = "" } = useParams()
  const { data, loading } = useQuery(CareSheetDocument, { variables: { token } })
  const sheet = data?.careSheet

  if (loading && !data) return <AuthLayout title="Loading care sheet…" />

  if (!sheet) {
    return (
      <AuthLayout
        title="This care sheet isn't available"
        subtitle="The link may be mistyped, or the trip is over. Ask whoever sent it for a new one."
      />
    )
  }

  const { sitterName, startsOn, endsOn, message, householdName, plannedBy, pets, children } = sheet
  const what = children.length && pets.length ? "Care info" : children.length ? "Babysitting" : "Pet care"

  return (
    <div className="pt-safe pb-safe min-h-dvh">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6 md:py-10 lg:px-10">
        <Logo />
        <header className="mt-2">
          <h1 className="text-2xl font-semibold tracking-tight">{what} for {householdName}</h1>
          <p className="mt-1 text-sm text-muted">
            For {sitterName} · {shortDate(localDate(startsOn))} – {shortDate(localDate(endsOn))}
          </p>
        </header>
        {message && (
          <Card className="p-4">
            <p className="text-sm whitespace-pre-line">“{message}”</p>
            {plannedBy && <p className="mt-1 text-sm text-muted">– {plannedBy}</p>}
          </Card>
        )}
        {children.map((kid) => (
          <section key={kid.id} className="mt-4 flex flex-col gap-4">
            <KidHeader kid={kid} />
            <KidCareSections kid={kid} />
          </section>
        ))}
        {pets.map((pet) => (
          <section key={pet.id} className="mt-4 flex flex-col gap-4">
            <PetHeader pet={pet} />
            <PetSections pet={pet} />
          </section>
        ))}
      </main>
    </div>
  )
}

export default CareSheetPage
