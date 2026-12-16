import { useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { AddShoppingItemDocument, type LeftoverFragment } from "@/__generated__/types"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { daysFromToday, relativeDay, shortDate, toDate, urgencyOf } from "@/utils/dateUtils"
import Modal from "../modal/Modal"
import useRestore from "../recoveryBin/useRestore"
import MenuSheet, { type Option } from "../sheet/MenuSheet"
import { toast } from "../toast/toast"
import Badge, { toneColors } from "../ui/Badge"
import { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import CheckButton from "../ui/CheckButton"
import { urgencyTone } from "../ui/urgencyTone"
import DeleteLeftoverForm from "./DeleteLeftoverForm"
import EditLeftoverForm from "./EditLeftoverForm"
import useDeleteLeftover from "./useDeleteLeftover"

// Long enough to see the check land before the card leaves the list
const EAT_DELAY_MS = 450

const trashLabel = (date: Date) => {
  const days = daysFromToday(date)
  if (days < 0) return `Past toss date · ${relativeDay(date)}`
  if (days === 0) return "Toss today"
  return `Toss ${relativeDay(date)}`
}

/** A leftover, as on the web: a date tile for its toss date, badges, a tick for "eaten", and "…" */
const LeftoverCard = (leftover: LeftoverFragment) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { id, name, trashBy, useBy, allergens } = leftover
  const trash = toDate(trashBy)
  const best = toDate(useBy)
  const urgency = trash ? urgencyOf(trash, 1) : "later"
  const tile = toneColors(urgency === "later" ? "accent" : urgencyTone[urgency], colors)
  const [eaten, setEaten] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteLeftover] = useDeleteLeftover(id)
  const { restoreLeftover } = useRestore()
  const [addToShopping] = useMutation(AddShoppingItemDocument, { refetchQueries: ["shoppingList"] })

  const shopFor = () =>
    addToShopping({ variables: { name } })
      .then(() => toast.success(`“${name}” is on the shopping list`))
      .catch(() => toast.error("Couldn't add it to the shopping list"))

  // Removes it without a confirmation: eating it is the happy path
  const markEaten = () => {
    if (eaten) return
    setEaten(true)
    setTimeout(() => {
      deleteLeftover()
        .then(() => toast.withUndo(`Enjoy the ${name}!`, () => restoreLeftover(id), {
          undone: `“${name}” is back in the fridge`,
          failed: "Couldn't put that leftover back",
        }))
        .catch(() => {
          setEaten(false)
          toast.error("Couldn't mark that leftover eaten")
        })
    }, EAT_DELAY_MS)
  }

  const options: Option[] = [
    { label: "Mark eaten", icon: "Check", onSelect: markEaten },
    { label: "Add to shopping list", icon: "ListBullet", onSelect: shopFor },
    { label: "Edit", icon: "Pencil1", onSelect: () => setEditOpen(true) },
    { label: "Delete", icon: "Trash", onSelect: () => setDeleteOpen(true), tone: "danger" },
  ]

  return (
    <Card style={[styles.card, eaten && styles.eaten]}>
      {trash && (
        <View style={[styles.tile, { backgroundColor: tile.bg }]}>
          <Text style={[styles.month, { color: tile.fg }]}>
            {trash.toLocaleDateString(undefined, { month: "short" }).toUpperCase()}
          </Text>
          <Text style={[styles.day, { color: tile.fg }]}>{trash.getDate()}</Text>
        </View>
      )}
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <View style={styles.badges}>
          {trash && <Badge tone={urgencyTone[urgency]} icon="Trash">{trashLabel(trash)}</Badge>}
          {best && <Badge icon="Clock">Best by {shortDate(best)}</Badge>}
          {allergens && <Badge tone="warn" icon="ExclamationTriangle">{allergens}</Badge>}
        </View>
      </View>
      <View style={styles.actions}>
        <CheckButton checked={eaten} onPress={markEaten} label={`Mark ${name} eaten`} />
        <IconButton icon="DotsHorizontal" label={`Options for ${name}`} onPress={() => setMenuOpen(true)} />
      </View>
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} options={options} />
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit leftover">
        <EditLeftoverForm leftover={leftover} />
      </Modal>
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete leftover?">
        <DeleteLeftoverForm id={id} name={name} />
      </Modal>
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 16, paddingRight: 8, paddingLeft: 16 },
  eaten: { opacity: 0.6 },
  tile: { width: 56, height: 56, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  month: { fontSize: 10, lineHeight: 12, fontWeight: "600", letterSpacing: 0.25 },
  day: { fontSize: 20, lineHeight: 22, fontWeight: "600", marginTop: 4 },
  main: { flex: 1, minWidth: 0 },
  name: { ...text["15"], fontWeight: "500", color: colors.ink },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  actions: { flexDirection: "row", alignItems: "center" },
}))

export default LeftoverCard
