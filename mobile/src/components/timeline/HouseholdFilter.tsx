import { Text, View } from "react-native"
import { useAuth } from "@/auth/authContext"
import { makeStyles, text } from "@/lib/theme"
import Select from "../forms/Select"
import { ALL_HOUSEHOLDS, type HouseholdSelection } from "./useHouseholdSelection"

type Props = Pick<HouseholdSelection, "value" | "households" | "setValue">

const HouseholdFilter = ({ value, households, setValue }: Props) => {
  const styles = useStyles()
  const { currentUser } = useAuth()

  // Nothing to choose between with a single household
  if (households.length < 2) return null

  const options = [
    ...households.map((h) => ({ value: h.id, label: `${h.name}${h.id === currentUser?.householdId ? " (current)" : ""}` })),
    { value: ALL_HOUSEHOLDS, label: "All households" },
  ]

  return (
    <View style={styles.row}>
      <Text style={styles.label}>Household</Text>
      <View style={styles.select}>
        <Select value={value} options={options} onChange={setValue} title="Household" accessibilityLabel="Household" compact />
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { ...text.sm, fontWeight: "500", color: colors.muted },
  select: { width: 224, maxWidth: "100%", flexShrink: 1 },
}))

export default HouseholdFilter
