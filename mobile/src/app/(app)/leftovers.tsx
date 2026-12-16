import { useQuery } from "@apollo/client/react"
import { LeftoversDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { useCreate } from "@/components/layout/createContext"
import Page from "@/components/layout/Page"
import LeftoverCard from "@/components/leftovers/LeftoverCard"
import Button from "@/components/ui/Button"
import EmptyState from "@/components/ui/EmptyState"
import { SkeletonList } from "@/components/ui/Skeleton"
import { toDate } from "@/utils/dateUtils"

export default function LeftoversScreen() {
  const { currentUser } = useAuth()
  // Named explicitly so each household has its own cache entry
  const householdId = currentUser?.householdId
  const { data, loading, refetch } = useQuery(LeftoversDocument, {
    variables: { householdId },
    skip: !currentUser,
    fetchPolicy: "cache-and-network",
  })
  const { openCreate } = useCreate()

  if ((loading || !currentUser) && !data) return <Page><SkeletonList /></Page>

  const leftovers = [...(data?.leftovers ?? [])].sort(
    (a, b) => (toDate(a.trashBy)?.getTime() ?? Infinity) - (toDate(b.trashBy)?.getTime() ?? Infinity)
  )

  return (
    <Page gap={12} onRefresh={refetch}>
      {leftovers.length
        ? leftovers.map((leftover) => <LeftoverCard key={leftover.id} {...leftover} />)
        : (
          <EmptyState
            icon="Cookie"
            title="The fridge is clear"
            description="Log leftovers as they go in and you'll see what to eat first — and what to toss."
            action={<Button icon="Plus" onPress={openCreate}>Add leftover</Button>}
          />
        )}
    </Page>
  )
}
