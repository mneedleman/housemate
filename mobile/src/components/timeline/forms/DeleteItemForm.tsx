import { useMutation } from "@apollo/client/react"
import { Text, View } from "react-native"
import { DeleteTimelineItemDocument } from "@/__generated__/types"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../../forms/FormActions"
import { useModal } from "../../modal/modalContext"
import useRestore from "../../recoveryBin/useRestore"
import { toast } from "../../toast/toast"

const DeleteItemForm = ({ id, title }: { id: string, title?: string }) => {
  const styles = useStyles()
  const { close } = useModal()
  const { restoreTask } = useRestore()
  const [deleteItem, { loading }] = useMutation(DeleteTimelineItemDocument, {
    variables: { id },
    refetchQueries: ["timelineItems", "recoveryBin"],
  })

  const onDelete = () =>
    deleteItem()
      .then(() => {
        close()
        toast.withUndo(title ? `Deleted “${title}”` : "Task deleted", () => restoreTask(id), {
          undone: title ? `Restored “${title}”` : "Task restored",
          failed: "Couldn't restore that task",
        })
      })
      .catch(() => toast.error("Couldn't delete that task"))

  return (
    <View style={styles.form}>
      <Text style={styles.muted}>
        {title ? <><Text style={styles.strong}>“{title}”</Text> will be removed for everyone in your household.</> : "This will be removed for everyone in your household."}
        {" "}You can restore it from the recovery bin.
      </Text>
      <FormActions submitLabel="Delete" variant="danger" submitting={loading} onSubmit={onDelete} />
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  form: { gap: 16 },
  muted: { ...text["15"], color: colors.muted },
  strong: { fontWeight: "500", color: colors.ink },
}))

export default DeleteItemForm
