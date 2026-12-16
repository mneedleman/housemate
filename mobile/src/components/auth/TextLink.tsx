import { Pressable, Text } from "react-native"
import { makeStyles, text } from "@/lib/theme"

/** An accent-colored text link, like the web's "font-medium text-accent hover:underline" */
const TextLink = ({ children, onPress }: { children: string, onPress: () => void }) => {
  const styles = useStyles()
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}>
      {({ pressed }) => <Text style={[styles.link, pressed && styles.pressed]}>{children}</Text>}
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  link: { ...text.sm, fontWeight: "500", color: colors.accent },
  pressed: { textDecorationLine: "underline" },
}))

export default TextLink
