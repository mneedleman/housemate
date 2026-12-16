import { useApolloClient, useMutation } from "@apollo/client/react"
import { useState } from "react"
import { Text, View } from "react-native"
import { AddShoppingItemDocument, DeleteLeftoverDocument, type LeftoverFragment, RestoreLeftoverDocument } from "@/__generated__/types"
import { makeStyles, text, useTheme } from "@/lib/theme"
import { daysFromToday, relativeDay, shortDate, toDate, urgencyOf } from "@/utils/dateUtils"
import MenuSheet, { type Option } from "../sheet/MenuSheet"
import { toast } from "../toast/toast"
import Badge, { toneColors } from "../ui/Badge"
import { IconButton } from "../ui/Button"
import Card from "../ui/Card"
import CheckButton from "../ui/CheckButton"
import { urgencyTone } from "../ui/urgencyTone"

// Long enough to see the check land before the card leaves the list
const EAT_DELAY_MS = 450

// Restoring puts it back in its list; both change what the bin holds
const RESTORE_REFETCH = ["recoveryBin", "timelineItems", "leftovers"]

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
  const apollo = useApolloClient()

  // Drop it from the cache, so it leaves every list (leftovers and dashboard) at once
  const [deleteLeftover] = useMutation(DeleteLeftoverDocument, {
    variables: { id },
    update: (cache) => {
      cache.evict({ id: cache.identify({ __typename: "Leftover", id }) })
      cache.gc()
    },
  })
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
        .then(() => toast.withUndo(`Enjoy the ${name}!`, () =>
          apollo.mutate({ mutation: RestoreLeftoverDocument, variables: { id }, refetchQueries: RESTORE_REFETCH }), {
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
