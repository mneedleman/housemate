import { useMutation } from "@apollo/client/react"
import { toast } from "react-toastify"
import { DeleteTimelineItemDocument } from "src/__generated__/types"
import FormActions from "src/components/forms/FormActions"
import useRestore from "src/components/recoveryBin/useRestore"
import { toastWithUndo } from "src/utils/toastWithUndo"

type Props = {
  id: string
  title?: string
}

const DeleteItemForm = ({ id, title }: Props) => {
  const [deleteItem, { loading }] = useMutation(DeleteTimelineItemDocument, {
    variables: { id },
    refetchQueries: ["timelineItems", "recoveryBin"]
  })

  const { restoreTask } = useRestore()

  const onDelete = () =>
    deleteItem()
      .then(() => toastWithUndo(title ? `Deleted “${title}”` : "Task deleted", () => restoreTask(id), {
        undone: title ? `Restored “${title}”` : "Task restored",
        failed: "Couldn't restore that task",
      }))
      .catch(() => toast.error("Couldn't delete that task"))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        {title ? <><span className="font-medium text-ink">“{title}”</span> will be removed for everyone in your household.</> : "This will be removed for everyone in your household."}
        {" "}You can restore it from the recovery bin.
      </p>
      <FormActions submitLabel="Delete" variant="danger" submitting={loading} onSubmit={onDelete} />
    </div>
  )
}

export default DeleteItemForm
