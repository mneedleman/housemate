import { useQuery } from "@apollo/client/react"
import { HouseholdsDocument } from "@/__generated__/types"
import HouseholdItem from "@/components/households/HouseholdItem"
import { useCreate } from "@/components/layout/createContext"
import Page from "@/components/layout/Page"
import Button from "@/components/ui/Button"
import EmptyState from "@/components/ui/EmptyState"
import { SkeletonList } from "@/components/ui/Skeleton"

export default function HouseholdsScreen() {
  const { data, loading, refetch } = useQuery(HouseholdsDocument, { fetchPolicy: "cache-and-network" })
  const { openCreate } = useCreate()

  if (loading && !data) return <Page><SkeletonList count={2} /></Page>
  const households = data?.households ?? []

  if (!households.length) {
    return (
      <Page onRefresh={refetch}>
        <EmptyState
          icon="Home"
          title="You're not in a household yet"
          description="Create one for your home, or ask someone to add you to theirs."
          action={<Button icon="Plus" onPress={openCreate}>New household</Button>}
        />
      </Page>
    )
  }

  return (
    <Page gap={12} onRefresh={refetch}>
      {households.map((household) => <HouseholdItem key={household.id} {...household} />)}
    </Page>
  )
}
