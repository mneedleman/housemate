import { useApolloClient } from "@apollo/client/react"
import { useState } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import { ShoppingListDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { useFieldStyles } from "@/components/forms/fieldStyles"
import Page from "@/components/layout/Page"
import ShoppingItemRow, { MAX_LENGTH } from "@/components/shopping/ShoppingItemRow"
import { useShoppingList } from "@/components/shopping/useShoppingList"
import Button from "@/components/ui/Button"
import Card from "@/components/ui/Card"
import EmptyState from "@/components/ui/EmptyState"
import Icon from "@/components/ui/Icon"
import { SkeletonList } from "@/components/ui/Skeleton"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"

/**
 * The household's shared shopping list: add what's needed, tick it off in the shop. Ticked
 * items stay under "Got it" for a couple of days, and what's bought often can be added again in
 * one tap. It works with no connection: changes show at once and are sent when there's one (see
 * offlineShopping).
 */
export default function ShoppingScreen() {
  const styles = useStyles()
  const fieldStyles = useFieldStyles()
  const { colors } = useTheme()
  const apollo = useApolloClient()
  const { currentUser } = useAuth()
  const { list, actions, loading } = useShoppingList()
  const [name, setName] = useState("")
  const [note, setNote] = useState("")
  const refetch = () => apollo.refetchQueries({ include: [ShoppingListDocument] }).catch(() => {})

  if (loading || (!currentUser && !list)) return <Page><SkeletonList /></Page>

  if (!list || !actions) {
    return (
      <Page>
        <EmptyState icon="ListBullet" title="No household yet" description="Join or create a household to share a shopping list." />
      </Page>
    )
  }

  const already = name.trim() && list.toBuy.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())

  const submit = () => {
    if (!name.trim() || already) return
    actions.add(name, note)
    setName("")
    setNote("")
  }

  const input = (props: { value: string, onChangeText: (value: string) => void, placeholder: string, label: string, last?: boolean }) => (
    <View style={fieldStyles.field}>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        accessibilityLabel={props.label}
        placeholderTextColor={withAlpha(colors.muted, 0.8)}
        selectionColor={colors.accent}
        maxLength={MAX_LENGTH}
        autoComplete="off"
        returnKeyType={props.last ? "done" : "next"}
        submitBehavior="submit"
        onSubmitEditing={submit}
        style={fieldStyles.input}
      />
    </View>
  )

  return (
    <Page onRefresh={refetch}>
      <Card style={styles.addCard}>
        <View style={styles.addForm}>
          {input({ value: name, onChangeText: setName, placeholder: "Add an item, e.g. milk", label: "Add an item" })}
          {input({ value: note, onChangeText: setNote, placeholder: "Note (optional)", label: "Note", last: true })}
          <Button icon="Plus" disabled={!name.trim() || !!already} onPress={submit} block>Add</Button>
        </View>
        {already && <Text style={styles.already}>“{already.name}” is already on the list.</Text>}
        {list.usual.length > 0 && (
          <View style={styles.usual} accessibilityLabel="Add again">
            {list.usual.map((usual) => (
              <Pressable key={usual} onPress={() => actions.add(usual)} accessibilityRole="button" accessibilityLabel={`Add ${usual}`}
                style={({ pressed }) => [styles.usualChip, pressed && styles.usualPressed]}>
                <Icon name="Plus" size={12} color={colors.muted} />
                <Text style={styles.usualText}>{usual}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      <View>
        <View style={styles.heading}>
          <Text style={styles.headingText} accessibilityRole="header">To buy</Text>
          <View style={styles.count}><Text style={styles.countText}>{list.toBuy.length}</Text></View>
        </View>
        {list.toBuy.length ? (
          <Card style={styles.list}>
            {list.toBuy.map((item, i) => (
              <View key={item.id} style={i > 0 && styles.divider}><ShoppingItemRow item={item} actions={actions} /></View>
            ))}
          </Card>
        ) : (
          <Text style={styles.muted}>Nothing to buy. Add what&apos;s running low and everyone in {list.household.name} will see it.</Text>
        )}
      </View>

      {list.bought.length > 0 && (
        <View>
          <View style={[styles.heading, styles.spread]}>
            <Text style={styles.headingText} accessibilityRole="header">Got it</Text>
            <Button variant="ghost" size="sm" onPress={actions.clearBought}>Clear</Button>
          </View>
          <Card style={styles.list}>
            {list.bought.map((item, i) => (
              <View key={item.id} style={i > 0 && styles.divider}><ShoppingItemRow item={item} actions={actions} /></View>
            ))}
          </Card>
        </View>
      )}
    </Page>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  addCard: { padding: 12 },
  addForm: { gap: 8 },
  already: { ...text.sm, color: colors.muted, marginTop: 8, paddingHorizontal: 4 },
  usual: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  usualChip: {
    flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: 12, paddingVertical: 4,
  },
  usualPressed: { borderColor: colors.accent },
  usualText: { ...text.sm, color: colors.muted },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, minHeight: 36 },
  spread: { justifyContent: "space-between" },
  headingText: { ...text.sm, fontWeight: "500", color: colors.muted },
  count: { borderRadius: 999, backgroundColor: colors.raised, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { ...text.xs, color: colors.muted },
  list: { overflow: "hidden" },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  muted: { ...text.sm, color: colors.muted },
}))
