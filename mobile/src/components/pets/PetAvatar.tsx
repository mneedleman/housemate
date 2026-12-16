import { Text, View } from "react-native"
import type { Species } from "@/__generated__/types"
import { useTheme } from "@/lib/theme"
import { speciesInfo } from "./petUtils"

const SIZES = { sm: { box: 28, radius: 8, font: 18 }, md: { box: 56, radius: 16, font: 30 }, lg: { box: 64, radius: 16, font: 36 } }

/** The species' emoji on an accent tile, as on the web */
const PetAvatar = ({ species, size = "md" }: { species: Species, size?: keyof typeof SIZES }) => {
  const { colors } = useTheme()
  const { box, radius, font } = SIZES[size]
  return (
    <View accessibilityElementsHidden importantForAccessibility="no"
      style={{ width: box, height: box, borderRadius: radius, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: font, lineHeight: font * 1.2 }}>{speciesInfo(species).emoji}</Text>
    </View>
  )
}

export default PetAvatar
