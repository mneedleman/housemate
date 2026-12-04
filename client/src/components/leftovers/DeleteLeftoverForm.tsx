import { toast } from "react-toastify"
import FormActions from "../forms/FormActions"
import useRestore from "../recoveryBin/useRestore"
import { toastWithUndo } from "src/utils/toastWithUndo"
import useDeleteLeftover from "./useDeleteLeftover"

type Props = {
  id: string
  name: string
}

const DeleteLeftoverForm = ({ id, name }: Props) => {
  const [deleteLeftover, { loading }] = useDeleteLeftover(id)

  const { restoreLeftover } = useRestore()

  const onDelete = () =>
    deleteLeftover()
      .then(() => toastWithUndo(`Deleted “${name}”`, () => restoreLeftover(id), {
        undone: `Restored “${name}”`,
        failed: "Couldn't restore that leftover",
      }))
      .catch(() => toast.error("Couldn't delete that leftover"))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        <span className="font-medium text-ink">“{name}”</span> will be deleted for everyone in your household.
        {" "}You can restore it from the recovery bin.
      </p>
      <FormActions submitLabel="Delete" variant="danger" submitting={loading} onSubmit={onDelete} />
    </div>
  )
}

export default DeleteLeftoverForm
