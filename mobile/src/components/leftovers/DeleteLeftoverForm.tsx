import { Text, View } from "react-native"
import { makeStyles, text } from "@/lib/theme"
import FormActions from "../forms/FormActions"
import { useModal } from "../modal/modalContext"
import useRestore from "../recoveryBin/useRestore"
import { toast } from "../toast/toast"
import useDeleteLeftover from "./useDeleteLeftover"

const DeleteLeftoverForm = ({ id, name }: { id: string, name: string }) => {
  const styles = useStyles()
  const { close } = useModal()
  const [deleteLeftover, { loading }] = useDeleteLeftover(id)
  const { restoreLeftover } = useRestore()

  const onDelete = () =>
    deleteLeftover()
      .then(() => {
        close()
        toast.withUndo(`Deleted “${name}”`, () => restoreLeftover(id), {
          undone: `Restored “${name}”`,
          failed: "Couldn't restore that leftover",
        })
      })
      .catch(() => toast.error("Couldn't delete that leftover"))

  return (
    <View style={styles.form}>
      <Text style={styles.muted}>
        <Text style={styles.strong}>“{name}”</Text> will be deleted for everyone in your household.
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

export default DeleteLeftoverForm
