import { useQuery } from "@apollo/client/react"
import { Text, View } from "react-native"
import { SuggestionDocument, type SuggestionFragment } from "@/__generated__/types"
import { makeStyles, text, useTheme, withAlpha } from "@/lib/theme"
import Button from "../ui/Button"
import Card from "../ui/Card"
import Icon from "../ui/Icon"
import useMarkSuggestionShown from "./useMarkSuggestionShown"
import useSuggestionActions from "./useSuggestionActions"

type BodyProps = {
  suggestion: SuggestionFragment
  /** Called once it's answered, to close the toast it's in */
  onAnswered?: () => void
}

/** A suggestion's title, detail and answers; the card's body, and the toast's (see toastSuggestion) */
export const SuggestionBody = ({ suggestion, onAnswered }: BodyProps) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const { apply, dismiss, busy } = useSuggestionActions()
  useMarkSuggestionShown(suggestion.id)
  const answer = (action: Promise<unknown>) => action.finally(() => onAnswered?.())

  return (
    <View style={styles.row}>
      <View style={styles.icon}><Icon name="MagicWand" size={16} color={colors.accentSoftInk} /></View>
      <View style={styles.flex}>
        <Text style={styles.title}>{suggestion.title}</Text>
        <Text style={styles.detail}>{suggestion.detail}</Text>
        <View style={styles.actions}>
          <Button size="sm" loading={busy} onPress={() => answer(apply(suggestion))}>{suggestion.actionLabel}</Button>
          <Button size="sm" variant="secondary" disabled={busy} onPress={() => answer(dismiss(suggestion))}>Not now</Button>
          {!onAnswered && (
            <Button size="sm" variant="ghost" disabled={busy} onPress={() => answer(dismiss(suggestion, true))}>
              Don&apos;t suggest this
            </Button>
          )}
        </View>
      </View>
    </View>
  )
}

/**
 * The one suggestion to show now, if there is one, at the top of the timeline: a change that would
 * make a task or a setting fit how you get on. Apply it (with undo), put it off ("Not now"), or
 * stop that kind of suggestion. Only ever yours.
 */
const SuggestionCard = () => {
  const styles = useStyles()
  const { data } = useQuery(SuggestionDocument, { fetchPolicy: "cache-and-network" })
  const suggestion = data?.suggestion
  if (!suggestion) return null

  return (
    <Card style={styles.card} accessibilityLabel="Suggestion">
      <SuggestionBody suggestion={suggestion} />
    </Card>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  card: { borderColor: withAlpha(colors.accent, 0.3), backgroundColor: withAlpha(colors.accentSoft, 0.3), paddingHorizontal: 20, paddingVertical: 16 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  icon: { width: 32, height: 32, borderRadius: 12, marginTop: 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft },
  flex: { flex: 1, minWidth: 0 },
  title: { ...text["15"], fontWeight: "500", color: colors.ink },
  detail: { ...text.sm, color: colors.muted, marginTop: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 12 },
}))

export default SuggestionCard
