import { toast } from "react-toastify"
import FormActions from "../forms/FormActions"
import useDeleteLeftover from "./useDeleteLeftover"

type Props = {
  id: string
  name: string
}

const DeleteLeftoverForm = ({ id, name }: Props) => {
  const [deleteLeftover, { loading }] = useDeleteLeftover(id)

  const onDelete = () =>
    deleteLeftover()
      .then(() => toast.success(`Deleted “${name}”`))
      .catch(() => toast.error("Couldn't delete that leftover"))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        <span className="font-medium text-ink">“{name}”</span> will be deleted for everyone in your household.
      </p>
      <FormActions submitLabel="Delete" variant="danger" submitting={loading} onSubmit={onDelete} />
    </div>
  )
}

export default DeleteLeftoverForm
