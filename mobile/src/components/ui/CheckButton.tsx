import { useEffect, useState } from "react"
import { Animated, Pressable } from "react-native"
import { makeStyles, useTheme } from "@/lib/theme"
import Icon from "./Icon"

type Props = {
  /** Fills the circle green: the action is under way */
  checked: boolean
  onPress: () => void
  label: string
}

// A round tick for a card's "done" action, the same 40pt as the card's options button
const CheckButton = ({ checked, onPress, label }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [scale] = useState(() => new Animated.Value(1))
  useEffect(() => {
    Animated.timing(scale, { toValue: checked ? 1.1 : 1, duration: 200, useNativeDriver: true }).start()
  }, [checked, scale])

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: checked }}
      disabled={checked}
      onPress={onPress}
      style={styles.target}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.circle,
            { transform: [{ scale: pressed ? 0.9 : scale }] },
            checked ? styles.checked : pressed && styles.pressed,
          ]}
        >
          <Icon name="Check" size={16} color={checked ? "#ffffff" : pressed ? colors.ok : "transparent"} />
        </Animated.View>
      )}
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  target: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  circle: {
    width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.line,
    alignItems: "center", justifyContent: "center",
  },
  pressed: { borderColor: colors.ok },
  checked: { borderColor: colors.ok, backgroundColor: colors.ok },
}))

export default CheckButton
