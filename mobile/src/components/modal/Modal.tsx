import type { PropsWithChildren } from "react"
import { ScrollView, Text, View } from "react-native"
import { makeStyles, text, tight } from "@/lib/theme"
import Sheet from "../sheet/Sheet"
import { IconButton } from "../ui/Button"
import { ModalContext } from "./modalContext"

type Props = {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
}

/** The web's Modal as it is on phones: a sheet with a title, a close button and a scrolling body */
const Modal = ({ open, onClose, title, description, children }: PropsWithChildren<Props>) => {
  const styles = useStyles()
  return (
    <Sheet open={open} onClose={onClose}>
      <ModalContext.Provider value={{ close: onClose }}>
        {title && (
          <View style={styles.header}>
            <View style={styles.titles}>
              <Text style={styles.title} accessibilityRole="header">{title}</Text>
              {description && <Text style={styles.description}>{description}</Text>}
            </View>
            <IconButton icon="Cross2" label="Close" onPress={onClose} />
          </View>
        )}
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </ModalContext.Provider>
    </Sheet>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingLeft: 12, paddingTop: 4 },
  titles: { flex: 1, minWidth: 0, paddingTop: 6 },
  title: { ...text.lg, ...tight(18), fontWeight: "600", color: colors.ink },
  description: { ...text.sm, color: colors.muted, marginTop: 2 },
  scroll: { flexGrow: 0 },
  body: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 8 },
}))

export default Modal
