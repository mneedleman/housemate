import { useMutation } from "@apollo/client/react"
import { toast } from "react-toastify"
import { DeleteLeftoverDocument } from "src/__generated__/types"
import FormActions from "../forms/FormActions"

type Props = {
  id: string
  name: string
}

const DeleteLeftoverForm = ({ id, name }: Props) => {
  const [deleteLeftover, { loading }] = useMutation(DeleteLeftoverDocument, {
    variables: { id },
    // Drop it from the cache, so it leaves every list (leftovers page and dashboard) at once
    update: (cache) => {
      cache.evict({ id: cache.identify({ __typename: "Leftover", id }) })
      cache.gc()
    },
  })

  const onDelete = () =>
    deleteLeftover()
      .then(() => toast.success(`Deleted “${name}”`))
      .catch(() => toast.error("Couldn't delete that leftover"))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        Eaten or tossed? <span className="font-medium text-ink">“{name}”</span> will be deleted for everyone in
        your household.
      </p>
      <FormActions submitLabel="Delete" variant="danger" submitting={loading} onSubmit={onDelete} />
    </div>
  )
}

export default DeleteLeftoverForm
