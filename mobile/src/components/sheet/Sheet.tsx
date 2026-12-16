import { type ReactNode, useEffect, useState } from "react"
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { makeStyles, useTheme } from "@/lib/theme"

type Props = {
  open: boolean
  onClose: () => void
  /** Runs once the sheet has finished closing, e.g. to open another */
  onClosed?: () => void
  children: ReactNode
}

/**
 * A panel that slides up from the bottom over a dimmed backdrop (the web's sheet-up animation).
 * It grows to fit what's in it, up to 92% of the screen, and rides up above the keyboard.
 */
const Sheet = ({ open, onClose, onClosed, children }: Props) => {
  const styles = useStyles()
  const { shadow } = useTheme()
  const insets = useSafeAreaInsets()
  const [progress] = useState(() => new Animated.Value(0))
  // Stays mounted through the closing animation
  const [visible, setVisible] = useState(open)
  if (open && !visible) setVisible(true)

  useEffect(() => {
    if (!visible) return
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 220 : 160,
      easing: open ? Easing.bezier(0.2, 0.8, 0.2, 1) : Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) {
        setVisible(false)
        onClosed?.()
      }
    })
  }, [open, visible, progress, onClosed])

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <View style={[styles.anchor, { paddingTop: insets.top + 24 }]} pointerEvents="box-none">
          <Animated.View
            style={[
              styles.sheet,
              shadow.pop,
              { paddingBottom: Math.max(insets.bottom, 12) },
              { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }) }] },
            ]}
          >
            <View style={styles.handle} />
            {children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  fill: { flex: 1 },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.4)" },
  anchor: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "92%", width: "100%", maxWidth: 560, alignSelf: "center",
    backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: colors.line, paddingHorizontal: 8, paddingTop: 10,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 8 },
}))

export default Sheet
