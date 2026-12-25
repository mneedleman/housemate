import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { Pressable, Text, View } from "react-native"
import type { ShoppingItemFragment } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import { relativeDay, toDate } from "@/utils/dateUtils"
import { firstName } from "@/utils/stringUtils"
import FormActions from "../forms/FormActions"
import FormInput from "../forms/FormInput"
import Modal from "../modal/Modal"
import { useModal } from "../modal/modalContext"
import MenuSheet, { type Option } from "../sheet/MenuSheet"
import { toast } from "../toast/toast"
import { IconButton } from "../ui/Button"
import Icon from "../ui/Icon"
import type { ShoppingActions } from "./offlineShopping"

export const MAX_LENGTH = 200

const useNameOf = () => {
  const { currentUser } = useAuth()
  return (user: ShoppingItemFragment["addedBy"]) =>
    !user ? "Someone" : user.id === currentUser?.id ? "You" : firstName(user.name) || user.email
}

type EditValues = { name: string, note: string }

/** Name and note of an item, changed */
const EditItemForm = ({ item, actions }: { item: ShoppingItemFragment, actions: ShoppingActions }) => {
  const formMethods = useForm<EditValues>({ defaultValues: { name: item.name, note: item.note ?? "" } })
  const { handleSubmit, formState: { isSubmitting } } = formMethods
  const { close } = useModal()

  // Saved on this phone at once, and sent when there's a connection
  const save = handleSubmit(({ name, note }) => {
    actions.edit(item.id, name, note)
    close()
  })

  return (
    <FormProvider {...formMethods}>
      <View style={{ gap: 12 }}>
        <FormInput<EditValues> name="name" label="What" maxLength={MAX_LENGTH} required errorMessage="Say what it is"
          validate={(value) => !!value.trim() || "Say what it is"} />
        <FormInput<EditValues> name="note" label="Note" placeholder="How many, which one" maxLength={MAX_LENGTH}
          returnKeyType="done" onSubmitEditing={() => save()} />
        <FormActions submitLabel="Save" submitting={isSubmitting} onSubmit={() => save()} />
      </View>
    </FormProvider>
  )
}

/** One item on the list: tick it off, or put it back; edit or remove it from "…" */
const ShoppingItemRow = ({ item, actions }: { item: ShoppingItemFragment, actions: ShoppingActions }) => {
  const styles = useStyles()
  const nameOf = useNameOf()
  const [editing, setEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const bought = !!item.boughtAt
  const boughtAt = toDate(item.boughtAt)

  const toggle = () => actions.setBought(item.id, !bought)

  const remove = () => {
    actions.remove(item.id)
    toast.withUndo(`Removed “${item.name}”`, async () => actions.add(item.name, item.note), {
      undone: `“${item.name}” is back on the list`,
      failed: "Couldn't put it back",
    })
  }

  const options: Option[] = [
    ...(bought ? [] : [{ label: "Edit", icon: "Pencil1" as const, onSelect: () => setEditing(true) }]),
    { label: "Remove", icon: "Trash", onSelect: remove, tone: "danger" },
  ]

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: bought }}
        accessibilityLabel={bought ? `Put ${item.name} back on the list` : `Got ${item.name}`}
        onPress={toggle}
        style={styles.target}
      >
        {({ pressed }) => (
          <View style={[styles.circle, bought && styles.circleOn, pressed && !bought && styles.circlePressed]}>
            {bought && <Icon name="Check" size={16} color="#ffffff" />}
          </View>
        )}
      </Pressable>
      <View style={styles.main}>
        <Text style={[styles.name, bought && styles.bought]}>
          {item.name}
          {item.note && <Text style={styles.note}> · {item.note}</Text>}
        </Text>
        <Text style={styles.meta}>
          {bought && boughtAt ? `${nameOf(item.boughtBy)} got it ${relativeDay(boughtAt)}` : `Added by ${nameOf(item.addedBy)}`}
        </Text>
      </View>
      <IconButton icon="DotsHorizontal" label={`Options for ${item.name}`} onPress={() => setMenuOpen(true)} />
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} options={options} />
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit item">
        {editing && <EditItemForm item={item} actions={actions} />}
      </Modal>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4, paddingLeft: 12, paddingRight: 4 },
  target: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  circlePressed: { borderColor: colors.ok },
  circleOn: { borderColor: colors.ok, backgroundColor: colors.ok },
  main: { flex: 1, minWidth: 0, paddingVertical: 8 },
  name: { ...text["15"], color: colors.ink },
  bought: { color: colors.muted, textDecorationLine: "line-through" },
  note: { color: colors.muted },
  meta: { ...text.xs, color: colors.muted },
}))

export default ShoppingItemRow
